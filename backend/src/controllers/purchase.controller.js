import mongoose from "mongoose";
import Customer from "../models/customer.model.js";
import Purchase from "../models/purchase.model.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { HttpError, withTransaction } from "../utils/transaction.js";
import { postLedgerEntry, reverseLedgerEntry, round2 } from "../services/ledger.service.js";
import { nextDocumentNumber } from "../services/documentNumber.service.js";
import {
    assertCanModify,
    recordBillCash,
    removeBillCash,
    resolvePaidAmount,
    revertLegacyBill,
    sendError,
    withPaymentSummaries,
} from "../services/bill.service.js";
import { queueBillEmail } from "../services/email.service.js";

/**
 * Purchase bill workflow (bill-wise settlement, see services/ledger.service.js):
 *
 *   bill total  = Σ(qty × rate + GST) − discount
 *   paidAmount  = money paid to the party on the bill now (0 … any amount)
 *   ledger      = −(bill total − paidAmount) on the party
 *
 * e.g. purchase 5,000, paid 3,000 → payable 2,000. The party's existing receivable (they owe us)
 * is set off first: receivable 5,000 → purchase 3,000 on credit → receivable 2,000, and the
 * sale that created the receivable stays open for the rest. Settled bills are locked.
 */

const POPULATE_CUSTOMER = {
    path: "custId",
    select: "farmerName companyName ownerName contact address customerType gstin receivableAmount payableAmount",
};

const buildLines = (products, billType) => {
    let rawTotal = 0;
    const lines = products.map((item) => {
        const amount = Number(item.amount) || 0;
        const rate = Number(item.rate) || 0;
        const cgst = billType === "GST" ? Number(item.cgst ?? item.CGST ?? 0) : 0;
        const sgst = billType === "GST" ? Number(item.sgst ?? item.SGST ?? 0) : 0;
        const subTotal = round2(amount * rate);
        const total = round2(subTotal + (subTotal * cgst) / 100 + (subTotal * sgst) / 100);
        rawTotal += total;
        return { productName: item.productName, amount, rate, cgst, sgst, subTotal, total };
    });
    return { lines, rawTotal: round2(rawTotal) };
};

const applyPurchase = async ({ purchase, body, userId, session }) => {
    const date = normalizeToUtcMidnight(body.date);
    if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid date.");

    const customer = await Customer.findOne({ _id: body.custId, isDelete: false, isActive: true }).session(session);
    if (!customer) throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found or inactive.");

    const billType = body.billType || purchase.billType || "Normal";
    const { lines, rawTotal } = buildLines(body.products, billType);
    const discount = round2(body.discount || 0);
    const totalAmount = round2(Math.max(0, rawTotal - discount));
    const paidAmount = resolvePaidAmount(body, "PURCHASE", customer, totalAmount);
    if (paidAmount > 0 && !body.transactionMode) {
        throw new HttpError(400, "VALIDATION_ERROR", "Payment mode is required when an amount is paid.");
    }

    const duplicate = await Purchase.findOne({ _id: { $ne: purchase._id }, date, custId: body.custId, totalAmount, createdBy: userId }).session(session);
    if (duplicate) throw new HttpError(409, "ALREADY_EXISTS", "A purchase with these details already exists on this date.");

    Object.assign(purchase, {
        date,
        custId: body.custId,
        billType,
        products: lines,
        discount,
        totalAmount,
        paidAmount,
        transactionMode: paidAmount > 0 ? body.transactionMode : undefined,
        remark: body.remark || "",
        createdBy: purchase.createdBy || userId,
    });

    // Sequential bill number (SEPB001…) issued once; kept when the bill is edited
    if (!purchase.billNo) purchase.billNo = await nextDocumentNumber("PURCHASE_BILL", session);

    const cash = await recordBillCash({ kind: "PURCHASE", doc: purchase, paid: paidAmount, mode: body.transactionMode, date, userId, session });
    const entry = await postLedgerEntry({
        customer,
        docType: "PURCHASE",
        docId: purchase._id,
        docNo: purchase.billNo,
        date,
        amount: totalAmount,
        paidAmount,
        note: body.remark,
        userId,
        session,
    });

    purchase.ledgerEntryId = entry._id;
    purchase.isPaid = entry.outstanding >= 0;
    purchase.settlement = { transactionId: cash?._id || null };
    await purchase.save({ session });
    return purchase;
};

const unapplyPurchase = async ({ purchase, userId, session }) => {
    if (!purchase.ledgerEntryId) {
        await revertLegacyBill({ kind: "PURCHASE", doc: purchase, userId, session, restock: false });
        return;
    }
    await reverseLedgerEntry(purchase.ledgerEntryId, { label: "purchase bill", userId, session });
    await removeBillCash({ kind: "PURCHASE", doc: purchase, userId, session });
};

const respondWithPurchase = async (res, status, message, purchaseId) => {
    const purchase = await Purchase.findById(purchaseId).populate(POPULATE_CUSTOMER).lean();
    const [withPayment] = await withPaymentSummaries([purchase], "PURCHASE");
    return successResponse(res, status, message, { purchase: withPayment });
};

export const addPurchase = async (req, res) => {
    const userId = req.user?._id || req.userId;
    try {
        const purchase = await withTransaction((session) =>
            applyPurchase({ purchase: new Purchase(), body: req.body, userId, session })
        );
        queueBillEmail("PURCHASE", purchase._id);
        return respondWithPurchase(res, 201, "Purchase added successfully.", purchase._id);
    } catch (error) {
        return sendError(res, error, "Add Purchase");
    }
};

export const updatePurchase = async (req, res) => {
    const purchaseId = req.params.purchaseId || req.params.id;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid purchase ID provided.");
    }

    try {
        await withTransaction(async (session) => {
            const purchase = await Purchase.findById(purchaseId).session(session);
            if (!purchase) throw new HttpError(404, "PURCHASE_NOT_FOUND", "Purchase bill not found.");
            assertCanModify(purchase, userId, "purchase bill", "update");

            await unapplyPurchase({ purchase, userId, session });
            await applyPurchase({ purchase, body: req.body, userId, session });
        });
        queueBillEmail("PURCHASE", purchaseId, { updated: true });
        return respondWithPurchase(res, 200, "Purchase updated successfully.", purchaseId);
    } catch (error) {
        return sendError(res, error, "Update Purchase");
    }
};

export const deletePurchase = async (req, res) => {
    const purchaseId = req.params.purchaseId || req.params.id;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid purchase ID provided.");
    }

    try {
        await withTransaction(async (session) => {
            const purchase = await Purchase.findById(purchaseId).session(session);
            if (!purchase) throw new HttpError(404, "PURCHASE_NOT_FOUND", "Purchase bill not found.");
            assertCanModify(purchase, userId, "purchase bill", "delete");

            await unapplyPurchase({ purchase, userId, session });
            await Purchase.deleteOne({ _id: purchase._id }).session(session);
        });
        return successResponse(res, 200, "Purchase bill deleted successfully and ledger changes reverted.");
    } catch (error) {
        return sendError(res, error, "Delete Purchase");
    }
};

export const getPurchases = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const range = parseAndValidateDateRange(startDate, endDate);
        if (range.error) {
            const { status, code, message } = range.error;
            return errorResponse(res, status, code, message);
        }

        const purchases = await Purchase.find({ date: { $gte: range.start, $lte: range.end } })
            .populate(POPULATE_CUSTOMER)
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .sort({ date: -1, createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Purchases fetched successfully.", {
            purchases: await withPaymentSummaries(purchases, "PURCHASE"),
        });
    } catch (error) {
        return sendError(res, error, "Get Purchases");
    }
};

export const getPurchase = async (req, res) => {
    try {
        const purchaseId = req.params.purchaseId || req.params.id;
        if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid purchase ID provided.");
        }

        const purchase = await Purchase.findById(purchaseId)
            .populate(POPULATE_CUSTOMER)
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .lean();
        if (!purchase) return errorResponse(res, 404, "PURCHASE_NOT_FOUND", "Purchase bill not found.");

        const [withPayment] = await withPaymentSummaries([purchase], "PURCHASE");
        return successResponse(res, 200, "Purchase fetched successfully.", { purchase: withPayment });
    } catch (error) {
        return sendError(res, error, "Get Purchase");
    }
};

export const addPurches = addPurchase;
export const updatePurches = updatePurchase;
export const getAllPurchases = getPurchases;
