import Account from "../models/account.model.js";
import Customer from "../models/customer.model.js";
import LedgerEntry from "../models/ledgerEntry.model.js";
import Store from "../models/store.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse } from "../utils/response.js";
import { HttpError } from "../utils/transaction.js";
import { adjustCash, findSettlingEntries, partyBalance, partyHasLedger, round2, shortDocNo, summarizeBill } from "./ledger.service.js";

/** Bills and payments can be changed by their creator within 2 days, and only while nothing has settled against them. */
export const EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

const BILL = {
    SALE: { label: "sale bill", cashType: "Credit", cashSign: 1, verb: "Received against" },
    PURCHASE: { label: "purchase bill", cashType: "Debit", cashSign: -1, verb: "Paid against" },
};

export const assertCanModify = (doc, userId, label, action) => {
    if (!doc.createdBy || String(doc.createdBy) !== String(userId)) {
        throw new HttpError(403, "FORBIDDEN", `Only the user who created this ${label} can ${action} it.`);
    }
    const created = new Date(doc.createdAt || doc.date).getTime();
    if (Date.now() - created > EDIT_WINDOW_MS) {
        throw new HttpError(403, "BILL_LOCKED", `This ${label} is locked and cannot be ${action}d after 2 days from creation.`);
    }
};

/**
 * Amount paid on the bill. New clients send `paidAmount`; older clients send `isPaid`,
 * which means "settle what is due on this bill after set-off" (true) or "full credit" (false).
 */
export const resolvePaidAmount = (body, kind, customer, total) => {
    if (body.paidAmount !== undefined && body.paidAmount !== null && body.paidAmount !== "") {
        return round2(body.paidAmount);
    }
    if (!body.isPaid) return 0;
    const balance = partyBalance(customer);
    // Opposite balance already offsets part of this bill
    const offset = kind === "SALE" ? Math.max(0, -balance) : Math.max(0, balance);
    return round2(Math.max(0, total - offset));
};

/** Cash-book line for money received / paid on a bill (the bill's ledger entry already includes it). */
export const recordBillCash = async ({ kind, doc, paid, mode, date, userId, session }) => {
    if (!(paid > 0)) return null;
    const cfg = BILL[kind];
    const [txn] = await Transaction.create(
        [
            {
                date,
                custId: doc.custId,
                totalAmount: round2(paid),
                transactionMode: mode || "Cash",
                transactionType: cfg.cashType,
                remark: `${cfg.verb} ${kind === "SALE" ? "sale" : "purchase"} bill ${doc.billNo || `#${shortDocNo(doc._id)}`}`,
                source: { docType: kind, docId: doc._id },
                createdBy: userId,
            },
        ],
        { session }
    );
    await adjustCash(cfg.cashSign * paid, userId, session);
    return txn;
};

export const removeBillCash = async ({ kind, doc, userId, session }) => {
    const txnId = doc.settlement?.transactionId;
    if (!txnId) return;
    const txn = await Transaction.findById(txnId).session(session);
    if (!txn) return;
    await Transaction.deleteOne({ _id: txn._id }).session(session);
    await adjustCash(-BILL[kind].cashSign * txn.totalAmount, userId, session);
};

/**
 * Bills recorded before bill-wise settlement carry a balance snapshot. They can only be undone
 * while the party has no ledger history yet (otherwise later postings depend on the balance).
 */
export const revertLegacyBill = async ({ kind, doc, userId, session, restock }) => {
    const custId = doc.custId?._id || doc.custId;
    if (await partyHasLedger(custId, session)) {
        throw new HttpError(
            409,
            "BILL_SETTLED",
            `This ${BILL[kind].label} was recorded before bill-wise settlement and the party has newer entries, so it can no longer be changed. Record a correcting bill or payment instead.`
        );
    }

    const s = doc.settlement || {};
    const customer = await Customer.findById(custId).session(session);
    if (customer) {
        customer.receivableAmount = round2(Math.max(0, Number(customer.receivableAmount || 0) - Number(s.customerReceivableChange || 0)));
        customer.payableAmount = round2(Math.max(0, Number(customer.payableAmount || 0) - Number(s.customerPayableChange || 0)));
        await customer.save({ session, validateModifiedOnly: true });
    }

    const inc = {};
    if (s.accountBalanceChange) inc.balance = -s.accountBalanceChange;
    if (s.accountReceivableChange) inc.receivableAmount = -s.accountReceivableChange;
    if (s.accountPayableChange) inc.payableAmount = -s.accountPayableChange;
    if (Object.keys(inc).length > 0) {
        await Account.findOneAndUpdate({}, { $inc: inc, $set: { updatedBy: userId } }, { upsert: true, setDefaultsOnInsert: true, session });
    }

    if (restock) await restoreStock(doc.products, userId, session);
    if (s.transactionId) await Transaction.deleteOne({ _id: s.transactionId }).session(session);
};

/** Takes sold quantities out of the store; throws INSUFFICIENT_STOCK. */
export const deductStock = async (lines, userId, session) => {
    for (const item of lines) {
        const required = item.unit === "QTY" ? item.quantity : item.weight;
        const updated = await Store.findOneAndUpdate(
            { productId: item.productId, availableStock: { $gte: required } },
            { $inc: { availableStock: -required }, $set: { updatedBy: userId } },
            { returnDocument: "after", session }
        );
        if (!updated) {
            const store = await Store.findOne({ productId: item.productId }).session(session).lean();
            throw new HttpError(
                400,
                "INSUFFICIENT_STOCK",
                `Insufficient stock for product '${item.productName || "item"}'. Available: ${store ? store.availableStock : 0}, Required: ${required}.`
            );
        }
    }
};

export const restoreStock = async (lines = [], userId, session) => {
    for (const item of lines) {
        const productId = item.productId?._id || item.productId;
        const amount = item.unit === "QTY" ? Number(item.quantity) : Number(item.weight);
        if (productId && amount > 0) {
            await Store.findOneAndUpdate(
                { productId },
                { $inc: { availableStock: amount }, $set: { updatedBy: userId } },
                { session }
            );
        }
    }
};

/** Adds `payment` (paid / adjusted / due / status / lock) to lean bill documents for API responses. */
export const withPaymentSummaries = async (bills, kind) => {
    const entryIds = bills.map((b) => b.ledgerEntryId).filter(Boolean);
    const [entries, settling] = await Promise.all([
        LedgerEntry.find({ _id: { $in: entryIds } }).lean(),
        findSettlingEntries(entryIds),
    ]);
    const entryById = new Map(entries.map((e) => [String(e._id), e]));

    return bills.map((bill) => {
        const entry = bill.ledgerEntryId ? entryById.get(String(bill.ledgerEntryId)) : null;
        const settledBy = entry ? settling.get(String(entry._id)) || [] : [];
        const payment = summarizeBill(bill, entry, settledBy, kind);
        const created = new Date(bill.createdAt || bill.date).getTime();
        return {
            ...bill,
            payment,
            // Why the bill can't be edited, if it can't (the UI shows this as a tooltip)
            lock: settledBy.length > 0 ? { reason: "SETTLED", settledBy } : Date.now() - created > EDIT_WINDOW_MS ? { reason: "EXPIRED" } : null,
        };
    });
};

/** Maps thrown errors to API responses. */
export const sendError = (res, error, context) => {
    if (error instanceof HttpError) {
        return errorResponse(res, error.status, error.code, error.message);
    }
    if (error?.code === 11000) {
        return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
    }
    console.error(`${context} Error:`, error?.message || error);
    return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
};
