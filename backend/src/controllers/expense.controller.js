import mongoose from "mongoose";
import Expense from "../models/expense.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";
import { HttpError, withTransaction } from "../utils/transaction.js";
import { adjustCash, round2 } from "../services/ledger.service.js";
import { assertCanModify, sendError } from "../services/bill.service.js";
import { nextDocumentNumber } from "../services/documentNumber.service.js";
import { queueVoucherEmail, queueVoucherEmailFrom, snapshotVoucher } from "../services/email.service.js";

/**
 * Business expenses. Every expense is paid in full when recorded:
 *   account balance −= totalAmount, and one Debit transaction (source "EXPENSE") in the cash book.
 * An edit applies only the difference to the account; a delete returns the amount.
 */

const populateExpense = (query) => query.populate("createdBy", "name email").populate("transactionId", "date totalAmount transactionMode");

const transactionRemark = (expense) =>
    [
        `Expense ${expense.expenseNo}: ${expense.category}`,
        expense.paidTo && `paid to ${expense.paidTo}`,
        expense.billNo && `bill ${expense.billNo}`,
        expense.remark,
    ]
        .filter(Boolean)
        .join(" - ")
        .slice(0, 250);

/** Writes the expense and keeps its cash-book line and the account balance in step. */
const applyExpense = async ({ expense, body, userId, session }) => {
    const date = normalizeToUtcMidnight(body.date);
    if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid expense date.");

    const previousAmount = round2(expense.totalAmount || 0);
    const isGst = body.billType === "GST";

    Object.assign(expense, {
        date,
        category: body.category,
        paidTo: body.paidTo || "",
        billNo: body.billNo || "",
        billType: body.billType || "Normal",
        items: body.items.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            rate: item.rate,
            cgst: isGst ? item.cgst || 0 : 0,
            sgst: isGst ? item.sgst || 0 : 0,
        })),
        paymentMode: body.paymentMode,
        remark: body.remark || "",
    });
    if (!expense.expenseNo) expense.expenseNo = await nextDocumentNumber("EXPENSE", session);

    // Computes item and bill totals (pre-validate hook)
    await expense.validate();
    if (!(expense.totalAmount > 0)) {
        throw new HttpError(400, "INVALID_AMOUNT", "Expense total must be greater than zero.");
    }

    const txnFields = {
        date,
        expenseId: expense._id,
        totalAmount: expense.totalAmount,
        transactionMode: expense.paymentMode,
        transactionType: "Debit",
        remark: transactionRemark(expense),
        source: { docType: "EXPENSE", docId: expense._id },
        settlement: { accountBalanceChange: -expense.totalAmount },
    };

    const existingTxn = expense.transactionId ? await Transaction.findById(expense.transactionId).session(session) : null;
    if (existingTxn) {
        Object.assign(existingTxn, txnFields);
        await existingTxn.save({ session });
    } else {
        const [txn] = await Transaction.create([{ ...txnFields, createdBy: userId }], { session });
        expense.transactionId = txn._id;
    }

    await adjustCash(previousAmount - expense.totalAmount, userId, session);
    await expense.save({ session });
    return expense;
};

export const getExpenses = async (req, res) => {
    try {
        const { startDate, endDate, category } = req.query;
        const range = parseAndValidateDateRange(startDate, endDate);
        if (range.error) {
            const { status, code, message } = range.error;
            return errorResponse(res, status, code, message);
        }

        const filter = { date: { $gte: range.start, $lte: range.end } };
        if (category && category !== "ALL") filter.category = category;

        const expenses = await populateExpense(Expense.find(filter).sort({ date: -1, createdAt: -1 })).lean();
        return successResponse(res, 200, "Expenses fetched successfully.", { expenses });
    } catch (error) {
        return sendError(res, error, "Get Expenses");
    }
};

export const getExpense = async (req, res) => {
    const { expenseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid expense ID provided.");
    }
    try {
        const expense = await populateExpense(Expense.findById(expenseId)).lean();
        if (!expense) return errorResponse(res, 404, "EXPENSE_NOT_FOUND", "Expense not found.");
        return successResponse(res, 200, "Expense fetched successfully.", { expense });
    } catch (error) {
        return sendError(res, error, "Get Expense");
    }
};

export const addExpense = async (req, res) => {
    const userId = req.user?._id || req.userId;
    try {
        const expense = await withTransaction((session) =>
            applyExpense({ expense: new Expense({ createdBy: userId }), body: req.body, userId, session })
        );
        queueVoucherEmail("EXPENSE", expense._id);
        return successResponse(res, 201, "Expense recorded successfully.", {
            expense: await populateExpense(Expense.findById(expense._id)).lean(),
        });
    } catch (error) {
        return sendError(res, error, "Add Expense");
    }
};

export const updateExpense = async (req, res) => {
    const { expenseId } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid expense ID provided.");
    }
    try {
        await withTransaction(async (session) => {
            const expense = await Expense.findById(expenseId).session(session);
            if (!expense) throw new HttpError(404, "EXPENSE_NOT_FOUND", "Expense not found.");
            assertCanModify(expense, userId, "expense", "update");
            await applyExpense({ expense, body: req.body, userId, session });
        });
        queueVoucherEmail("EXPENSE", expenseId, { action: "updated" });
        return successResponse(res, 200, "Expense updated successfully.", {
            expense: await populateExpense(Expense.findById(expenseId)).lean(),
        });
    } catch (error) {
        return sendError(res, error, "Update Expense");
    }
};

export const deleteExpense = async (req, res) => {
    const { expenseId } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(expenseId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid expense ID provided.");
    }
    try {
        // The record is gone once deleted, so capture what the email needs first
        const snapshot = await snapshotVoucher("EXPENSE", expenseId);
        await withTransaction(async (session) => {
            const expense = await Expense.findById(expenseId).session(session);
            if (!expense) throw new HttpError(404, "EXPENSE_NOT_FOUND", "Expense not found.");
            assertCanModify(expense, userId, "expense", "delete");

            if (expense.transactionId) {
                await Transaction.deleteOne({ _id: expense.transactionId }).session(session);
            }
            await adjustCash(expense.totalAmount, userId, session);
            await Expense.deleteOne({ _id: expense._id }).session(session);
        });
        queueVoucherEmailFrom(snapshot, { action: "deleted" });
        return successResponse(res, 200, "Expense deleted and amount returned to the account.");
    } catch (error) {
        return sendError(res, error, "Delete Expense");
    }
};
