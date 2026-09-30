import ENV from "../config/env.js";
import Counter from "../models/counter.model.js";
import Customer from "../models/customer.model.js";
import Employee from "../models/employee.model.js";
import Expense from "../models/expense.model.js";
import LedgerEntry from "../models/ledgerEntry.model.js";
import Purchase from "../models/purchase.model.js";
import Sell from "../models/sell.model.js";

/**
 * Human-readable, sequential document numbers:
 *
 *   <COMPANY_CODE><series code><running number, at least 3 digits>
 *   SESB001, SESB002 … (sale bills)    SEPB001 … (purchase bills)
 *   SEEMP001 … (employees)             SECUS001 … (customers / suppliers)
 *   SEEXP001 … (expenses)
 *
 * COMPANY_CODE comes from the backend .env. Numbers are issued by an atomic counter, never
 * reused (a deleted bill's number is not handed out again — standard for invoices), and a bill
 * created inside a transaction that fails does not consume a number.
 */
export const DOCUMENT_SERIES = {
    SALE_BILL: { code: "SB", model: Sell, field: "billNo", ledgerDocType: "SALE" },
    PURCHASE_BILL: { code: "PB", model: Purchase, field: "billNo", ledgerDocType: "PURCHASE" },
    EMPLOYEE: { code: "EMP", model: Employee, field: "employeeCode" },
    CUSTOMER: { code: "CUS", model: Customer, field: "customerCode" },
    EXPENSE: { code: "EXP", model: Expense, field: "expenseNo" },
};

const MIN_DIGITS = 3;

export const formatDocumentNumber = (series, seq) =>
    `${ENV.COMPANY_CODE}${DOCUMENT_SERIES[series].code}${String(seq).padStart(MIN_DIGITS, "0")}`;

/** Next number in a series, e.g. nextDocumentNumber("SALE_BILL") → "SESB007". */
export const nextDocumentNumber = async (series, session = null) => {
    if (!DOCUMENT_SERIES[series]) throw new Error(`Unknown document series: ${series}`);
    const counter = await Counter.findOneAndUpdate(
        { _id: series },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: "after", session }
    );
    return formatDocumentNumber(series, counter.seq);
};

/**
 * Gives every existing record without a number one, oldest first, from the same counter.
 * Idempotent and safe to run on every cold start: each record is only updated while it still
 * has no number, so concurrent runs can at worst skip a number, never duplicate one.
 */
export const backfillDocumentNumbers = async () => {
    const summary = {};
    for (const [series, { model, field, ledgerDocType }] of Object.entries(DOCUMENT_SERIES)) {
        const missing = await model
            .find({ $or: [{ [field]: { $exists: false } }, { [field]: null }, { [field]: "" }] })
            .sort({ createdAt: 1, _id: 1 })
            .select("_id")
            .lean();

        let assigned = 0;
        for (const doc of missing) {
            const number = await nextDocumentNumber(series);
            const result = await model.updateOne(
                { _id: doc._id, $or: [{ [field]: { $exists: false } }, { [field]: null }, { [field]: "" }] },
                { $set: { [field]: number } }
            );
            if (result.modifiedCount === 1) {
                assigned++;
                // Lock messages and statements show the bill number of ledger entries
                if (ledgerDocType) {
                    await LedgerEntry.updateMany({ docType: ledgerDocType, docId: doc._id }, { $set: { docNo: number } });
                }
            }
        }
        if (assigned > 0) summary[series] = assigned;
    }
    if (Object.keys(summary).length > 0) {
        console.log("Document numbers assigned to existing records:", summary);
    }
    return summary;
};
