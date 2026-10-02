import mongoose from "mongoose";
import Customer from "../models/customer.model.js";
import Product from "../models/product.model.js";
import Sell from "../models/sell.model.js";
import { successResponse, errorResponse } from "../utils/response.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";
import { HttpError, withTransaction } from "../utils/transaction.js";
import { postLedgerEntry, reverseLedgerEntry, round2 } from "../services/ledger.service.js";
import { nextDocumentNumber } from "../services/documentNumber.service.js";
import {
    assertCanModify,
    deductStock,
    recordBillCash,
    removeBillCash,
    resolvePaidAmount,
    restoreStock,
    revertLegacyBill,
    sendError,
    withPaymentSummaries,
} from "../services/bill.service.js";
import { queueBillEmail } from "../services/email.service.js";

/**
 * Sale bill workflow (bill-wise settlement, see services/ledger.service.js):
 *
 *   bill total  = Σ(qty|weight × rate) − discount
 *   paidAmount  = money received on the bill now (0 … any amount)
 *   ledger      = +(bill total − paidAmount) on the party
 *
 * The party's existing payable (company owes them) is set off first, so e.g.
 *   party payable 3,000 → sale 7,000 → net due 4,000
 *     received 4,000 → balance 0; received 0 → receivable 4,000; received 5,000 → payable 1,000.
 * A bill that a later bill / payment has settled against is locked for edit and delete.
 */

const POPULATE = [
    { path: "custId", select: "farmerName companyName ownerName contact address customerType gstin receivableAmount payableAmount" },
    { path: "products.productId", select: "name unit" },
];

const buildLines = async (products, session) => {
    const lines = [];
    let rawTotal = 0;
    for (const item of products) {
        const product = await Product.findOne({ _id: item.productId, isDelete: false, isActive: true }).session(session);
        if (!product) {
            throw new HttpError(404, "PRODUCT_NOT_FOUND", `Product with ID '${item.productId}' not found or inactive.`);
        }
        if (product.unit !== item.unit) {
            throw new HttpError(
                400,
                "UNIT_MISMATCH",
                `Unit mismatch for '${product.name}'. Product unit is '${product.unit}', but received '${item.unit}'.`
            );
        }
        const quantity = Number(item.quantity) || 0;
        const weight = Number(item.weight) || 0;
        const rate = Number(item.rate) || 0;
        const total = round2((item.unit === "QTY" ? quantity : weight) * rate);
        rawTotal += total;
        lines.push({ productId: item.productId, productName: product.name, unit: item.unit, quantity, weight, rate, total });
    }
    return { lines, rawTotal: round2(rawTotal) };
};

/** Fills `sell` from the request and posts stock, cash and ledger. Used by create and update. */
const applySale = async ({ sell, body, userId, session }) => {
    const date = normalizeToUtcMidnight(body.date);
    if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid date.");

    const customer = await Customer.findOne({ _id: body.custId, isDelete: false, isActive: true }).session(session);
    if (!customer) throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found or inactive.");

    const { lines, rawTotal } = await buildLines(body.products, session);
    const discount = round2(body.discount || 0);
    const totalAmount = round2(Math.max(0, rawTotal - discount));
    const paidAmount = resolvePaidAmount(body, "SALE", customer, totalAmount);
    if (paidAmount > 0 && !body.transactionMode) {
        throw new HttpError(400, "VALIDATION_ERROR", "Payment mode is required when an amount is received.");
    }

    const duplicate = await Sell.findOne({ _id: { $ne: sell._id }, date, custId: body.custId, totalAmount, createdBy: userId }).session(session);
    if (duplicate) throw new HttpError(409, "ALREADY_EXISTS", "A sale bill with these details already exists on this date.");

    await deductStock(lines, userId, session);

    Object.assign(sell, {
        date,
        custId: body.custId,
        products: lines,
        discount,
        totalAmount,
        paidAmount,
        transactionMode: paidAmount > 0 ? body.transactionMode : undefined,
        remark: body.remark || "",
        createdBy: sell.createdBy || userId,
    });

    // Sequential bill number (SESB001…) issued once; kept when the bill is edited
    if (!sell.billNo) sell.billNo = await nextDocumentNumber("SALE_BILL", session);

    const cash = await recordBillCash({ kind: "SALE", doc: sell, paid: paidAmount, mode: body.transactionMode, date, userId, session });
    const entry = await postLedgerEntry({
        customer,
        docType: "SALE",
        docId: sell._id,
        docNo: sell.billNo,
        date,
        amount: totalAmount,
        paidAmount,
        note: body.remark,
        userId,
        session,
    });

    sell.ledgerEntryId = entry._id;
    sell.isPaid = entry.outstanding <= 0;
    sell.settlement = { transactionId: cash?._id || null };
    await sell.save({ session });
    return sell;
};

/** Undoes a sale's stock, cash and ledger effects. Throws BILL_SETTLED when a later entry depends on it. */
const unapplySale = async ({ sell, userId, session }) => {
    if (!sell.ledgerEntryId) {
        await revertLegacyBill({ kind: "SALE", doc: sell, userId, session, restock: true });
        return;
    }
    await reverseLedgerEntry(sell.ledgerEntryId, { label: "sale bill", userId, session });
    await removeBillCash({ kind: "SALE", doc: sell, userId, session });
    await restoreStock(sell.products, userId, session);
};

const respondWithSell = async (res, status, message, sellId) => {
    const sell = await Sell.findById(sellId).populate(POPULATE).lean();
    const [withPayment] = await withPaymentSummaries([sell], "SALE");
    return successResponse(res, status, message, { sell: withPayment });
};

export const addSell = async (req, res) => {
    const userId = req.user?._id || req.userId;
    try {
        const sell = await withTransaction((session) => applySale({ sell: new Sell(), body: req.body, userId, session }));
        queueBillEmail("SALE", sell._id);
        return respondWithSell(res, 201, "Sale bill created successfully.", sell._id);
    } catch (error) {
        return sendError(res, error, "Add Sell");
    }
};

export const updateSell = async (req, res) => {
    const sellId = req.params.sellId || req.params.id;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(sellId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid sale bill ID provided.");
    }

    try {
        await withTransaction(async (session) => {
            const sell = await Sell.findById(sellId).session(session);
            if (!sell) throw new HttpError(404, "SELL_NOT_FOUND", "Sale bill not found.");
            assertCanModify(sell, userId, "sale bill", "update");

            await unapplySale({ sell, userId, session });
            await applySale({ sell, body: req.body, userId, session });
        });
        queueBillEmail("SALE", sellId, { updated: true });
        return respondWithSell(res, 200, "Sale bill updated successfully.", sellId);
    } catch (error) {
        return sendError(res, error, "Update Sell");
    }
};

export const deleteSell = async (req, res) => {
    const sellId = req.params.sellId || req.params.id;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(sellId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid sale bill ID provided.");
    }

    try {
        await withTransaction(async (session) => {
            const sell = await Sell.findById(sellId).session(session);
            if (!sell) throw new HttpError(404, "SELL_NOT_FOUND", "Sale bill not found.");
            assertCanModify(sell, userId, "sale bill", "delete");

            await unapplySale({ sell, userId, session });
            await Sell.deleteOne({ _id: sell._id }).session(session);
        });
        return successResponse(res, 200, "Sale bill deleted successfully and all changes reverted.");
    } catch (error) {
        return sendError(res, error, "Delete Sell");
    }
};

export const getSells = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const range = parseAndValidateDateRange(startDate, endDate);
        if (range.error) {
            const { status, code, message } = range.error;
            return errorResponse(res, status, code, message);
        }

        const sells = await Sell.find({ date: { $gte: range.start, $lte: range.end } })
            .populate(POPULATE)
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .sort({ date: -1, createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Sale bills fetched successfully.", { sells: await withPaymentSummaries(sells, "SALE") });
    } catch (error) {
        return sendError(res, error, "Get Sells");
    }
};

export const getSell = async (req, res) => {
    try {
        const sellId = req.params.sellId || req.params.id;
        if (!mongoose.Types.ObjectId.isValid(sellId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid sale bill ID provided.");
        }

        const sell = await Sell.findById(sellId)
            .populate(POPULATE)
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .lean();
        if (!sell) return errorResponse(res, 404, "SELL_NOT_FOUND", "Sale bill not found.");

        const [withPayment] = await withPaymentSummaries([sell], "SALE");
        return successResponse(res, 200, "Sale bill fetched successfully.", { sell: withPayment });
    } catch (error) {
        return sendError(res, error, "Get Sell");
    }
};

export const addSale = addSell;
export const updateSale = updateSell;
export const getAllSells = getSells;
export const getSale = getSell;
export const deleteSale = deleteSell;
