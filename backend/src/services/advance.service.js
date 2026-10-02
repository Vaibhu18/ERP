import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Employee from "../models/employee.model.js";
import EmployeeAdvance from "../models/employeeAdvance.model.js";
import Transaction from "../models/transaction.model.js";
import { HttpError } from "../utils/transaction.js";
import { round2 } from "./ledger.service.js";

/**
 * Employee advances: money lent to staff ahead of salary, recovered later by Payroll.
 *
 *   give     account balance −= amount     (cash leaves the business)
 *            account receivable += amount  (the employee now owes it)
 *            employee.advancedAmount += amount  (added to whatever they already owe)
 *            one Debit cash-book line (source "ADVANCE") + one EmployeeAdvance record
 *   receive  the opposite: cash comes back, receivable and the employee's advance go down,
 *            one Credit cash-book line; never more than the employee owes
 *
 * Runs in the caller's session so it commits together or not at all.
 */

const advanceRemark = (employee, remark) =>
    `Advance given to ${employee.name}${employee.employeeCode ? ` (${employee.employeeCode})` : ""}${remark ? ` - ${remark}` : ""}`.slice(0, 250);

/** Debits cash and raises the staff-advance receivable in one atomic update; refuses when the account cannot cover it. */
const moveAccountForAdvance = async (amount, userId, session) => {
    const updated = await Account.findOneAndUpdate(
        { balance: { $gte: amount } },
        { $inc: { balance: -amount, receivableAmount: amount }, $set: { updatedBy: userId } },
        { returnDocument: "after", session }
    );
    if (updated) return;

    if (!(await Account.exists({}).session(session))) {
        throw new HttpError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
    }
    throw new HttpError(400, "INSUFFICIENT_BALANCE", "Insufficient balance in the account to give this advance.");
};

/** Gives `amount` to an active employee. Returns the saved EmployeeAdvance document. */
export const giveAdvance = async ({ empId, amount, date, paymentMode = "Cash", remark = "", userId, session }) => {
    const value = round2(amount);
    if (!(value > 0)) throw new HttpError(400, "INVALID_AMOUNT", "Advance amount must be greater than zero.");

    const employee = await Employee.findOne({ _id: empId, isDelete: false }).session(session).lean();
    if (!employee) throw new HttpError(404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
    if (employee.isActive === false) {
        throw new HttpError(400, "EMPLOYEE_INACTIVE", `${employee.name} is inactive. Activate the employee before giving an advance.`);
    }

    await moveAccountForAdvance(value, userId, session);
    await Employee.updateOne({ _id: empId }, { $inc: { advancedAmount: value } }, { session });

    // The id is chosen up front so the cash line can point at its advance from the start
    const advanceId = new mongoose.Types.ObjectId();
    const [txn] = await Transaction.create(
        [
            {
                date,
                empId,
                totalAmount: value,
                transactionMode: paymentMode,
                transactionType: "Debit",
                remark: advanceRemark(employee, remark),
                source: { docType: "ADVANCE", docId: advanceId },
                settlement: { accountBalanceChange: -value, accountReceivableChange: value },
                createdBy: userId,
            },
        ],
        { session }
    );

    const [advance] = await EmployeeAdvance.create(
        [{ _id: advanceId, empId, date, amount: value, paymentMode, remark, transactionId: txn._id, createdBy: userId }],
        { session }
    );

    return advance;
};

/**
 * The employee pays back `amount` of their advance. The cash returns to the account, the receivable and the
 * employee's advance go down, and a Credit cash-book line is written. Refuses more than they owe.
 * Returns the saved EmployeeAdvance document (type "RECEIVED").
 */
export const receiveAdvance = async ({ empId, amount, date, paymentMode = "Cash", remark = "", userId, session }) => {
    const value = round2(amount);
    if (!(value > 0)) throw new HttpError(400, "INVALID_AMOUNT", "Amount received must be greater than zero.");

    // Atomic: only succeeds while the employee still owes at least this much
    const employee = await Employee.findOneAndUpdate(
        { _id: empId, isDelete: false, advancedAmount: { $gte: value - 0.005 } },
        { $inc: { advancedAmount: -value } },
        { returnDocument: "after", session }
    ).lean();

    if (!employee) {
        const existing = await Employee.findOne({ _id: empId, isDelete: false }).session(session).select("name advancedAmount").lean();
        if (!existing) throw new HttpError(404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
        const owed = round2(existing.advancedAmount || 0);
        throw new HttpError(
            400,
            "ADVANCE_EXCEEDED",
            owed > 0
                ? `${existing.name} owes ₹${owed} of advance, so ₹${value} cannot be received.`
                : `${existing.name} has no advance to receive.`
        );
    }
    if (employee.advancedAmount < 0) {
        await Employee.updateOne({ _id: empId }, { $set: { advancedAmount: 0 } }, { session });
    }

    await Account.findOneAndUpdate(
        {},
        { $inc: { balance: value, receivableAmount: -value }, $set: { updatedBy: userId } },
        { upsert: true, setDefaultsOnInsert: true, session }
    );

    const advanceId = new mongoose.Types.ObjectId();
    const [txn] = await Transaction.create(
        [
            {
                date,
                empId,
                totalAmount: value,
                transactionMode: paymentMode,
                transactionType: "Credit",
                remark: `Advance received from ${employee.name}${employee.employeeCode ? ` (${employee.employeeCode})` : ""}${remark ? ` - ${remark}` : ""}`.slice(0, 250),
                source: { docType: "ADVANCE", docId: advanceId },
                settlement: { accountBalanceChange: value, accountReceivableChange: -value },
                createdBy: userId,
            },
        ],
        { session }
    );

    const [advance] = await EmployeeAdvance.create(
        [{ _id: advanceId, empId, type: "RECEIVED", date, amount: value, paymentMode, remark, transactionId: txn._id, createdBy: userId }],
        { session }
    );

    return advance;
};
