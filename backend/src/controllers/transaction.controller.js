import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Customer from "../models/customer.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";

/**
 * Pure calculation function for Transaction Financial Settlement.
 *
 * Rules:
 * 1. DEBIT (Company pays Customer -> Money OUT: account.balance -= amount):
 *    - Offsets existing company debt to customer (customer.payableAmount):
 *      offset = Math.min(initialPay, amount)
 *      finalCustPay = initialPay - offset
 *      accountPayChange = -offset
 *    - If excess amount paid > 0:
 *      Becomes Customer Receivable (customer now owes company):
 *      finalCustRec = initialRec + excess
 *      accountRecChange = +excess
 *    - accountBalanceChange = -amount
 *
 * 2. CREDIT (Customer pays Company -> Money IN: account.balance += amount):
 *    - Offsets existing customer debt to company (customer.receivableAmount):
 *      offset = Math.min(initialRec, amount)
 *      finalCustRec = initialRec - offset
 *      accountRecChange = -offset
 *    - If excess amount received > 0:
 *      Becomes Company Payable (company now owes customer):
 *      finalCustPay = initialPay + excess
 *      accountPayChange = +excess
 *    - accountBalanceChange = +amount
 */
export const calculateTransactionSettlement = (customer, totalAmount, transactionType) => {
    const initialRec = Number(customer?.receivableAmount || 0);
    const initialPay = Number(customer?.payableAmount || 0);
    const amount = Number(totalAmount || 0);

    let finalCustRec = initialRec;
    let finalCustPay = initialPay;
    let accountBalanceChange = 0;
    let accountRecChange = 0;
    let accountPayChange = 0;

    if (transactionType === "Debit") {
        accountBalanceChange = -amount;

        if (initialPay > 0) {
            const offset = Math.min(initialPay, amount);
            finalCustPay = Number((initialPay - offset).toFixed(2));
            accountPayChange = -offset;

            const excess = Number((amount - offset).toFixed(2));
            if (excess > 0) {
                finalCustRec = Number((initialRec + excess).toFixed(2));
                accountRecChange = excess;
            }
        } else {
            finalCustRec = Number((initialRec + amount).toFixed(2));
            accountRecChange = amount;
        }
    } else if (transactionType === "Credit") {
        accountBalanceChange = amount;

        if (initialRec > 0) {
            const offset = Math.min(initialRec, amount);
            finalCustRec = Number((initialRec - offset).toFixed(2));
            accountRecChange = -offset;

            const excess = Number((amount - offset).toFixed(2));
            if (excess > 0) {
                finalCustPay = Number((initialPay + excess).toFixed(2));
                accountPayChange = excess;
            }
        } else {
            finalCustPay = Number((initialPay + amount).toFixed(2));
            accountPayChange = amount;
        }
    }

    return {
        initialRec,
        initialPay,
        finalCustRec,
        finalCustPay,
        accountBalanceChange,
        accountRecChange,
        accountPayChange,
    };
};

/**
 * Reverts customer and account balance changes for a transaction.
 * Used during Phase 1 of updateTransaction and deleteTransaction.
 */
export const revertTransactionSettlement = async (existingTransaction, userId) => {
    const oldCustId = existingTransaction.custId?._id || existingTransaction.custId;

    // 1. Revert Customer balances
    const revCustRec = -(existingTransaction.settlement?.customerReceivableChange || 0);
    const revCustPay = -(existingTransaction.settlement?.customerPayableChange || 0);

    const oldCustomer = await Customer.findById(oldCustId);
    if (oldCustomer) {
        oldCustomer.receivableAmount = Math.max(0, Number((Number(oldCustomer.receivableAmount || 0) + revCustRec).toFixed(2)));
        oldCustomer.payableAmount = Math.max(0, Number((Number(oldCustomer.payableAmount || 0) + revCustPay).toFixed(2)));
        await oldCustomer.save();
    }

    // 2. Revert Account increments
    const revAcctBal = -(existingTransaction.settlement?.accountBalanceChange || 0);
    const revAcctRec = -(existingTransaction.settlement?.accountReceivableChange || 0);
    const revAcctPay = -(existingTransaction.settlement?.accountPayableChange || 0);

    const acctInc = {};
    if (revAcctBal !== 0) acctInc.balance = revAcctBal;
    if (revAcctRec !== 0) acctInc.receivableAmount = revAcctRec;
    if (revAcctPay !== 0) acctInc.payableAmount = revAcctPay;

    if (Object.keys(acctInc).length > 0) {
        await Account.findOneAndUpdate(
            {},
            {
                $inc: acctInc,
                $set: { updatedBy: userId },
            },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );
    }

    return {
        oldCustId,
        revCustRec,
        revCustPay,
        revAcctBal,
        revAcctRec,
        revAcctPay,
    };
};

export const addTransaction = async (req, res) => {
    let customerModified = false;
    let accountModified = false;
    let createdTransaction = null;

    let initialRec = 0;
    let initialPay = 0;
    let accountBalanceChange = 0;
    let accountRecChange = 0;
    let accountPayChange = 0;

    const userId = req.user?._id || req.userId;

    try {
        const { date, custId, totalAmount, paymentMode, transactionMode, transactionType, remark } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const customer = await Customer.findOne({ _id: custId, isDelete: false, isActive: true });
        if (!customer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found or inactive.");
        }

        const amount = Number(Number(totalAmount || 0).toFixed(2));
        if (amount <= 0) {
            return errorResponse(res, 400, "INVALID_AMOUNT", "Transaction amount must be greater than zero.");
        }

        const mode = transactionMode || paymentMode || "Cash";

        // Prevent duplicate transaction on same date
        const isDuplicate = await Transaction.findOne({
            date: normalizedDate,
            custId,
            totalAmount: amount,
            transactionType,
            transactionMode: mode,
            createdBy: userId,
        });

        if (isDuplicate) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A transaction with these exact details already exists on this date.");
        }

        // Run settlement calculation
        const settlement = calculateTransactionSettlement(customer, amount, transactionType);
        initialRec = settlement.initialRec;
        initialPay = settlement.initialPay;
        accountBalanceChange = settlement.accountBalanceChange;
        accountRecChange = settlement.accountRecChange;
        accountPayChange = settlement.accountPayChange;

        // 1. Update Customer
        customer.receivableAmount = settlement.finalCustRec;
        customer.payableAmount = settlement.finalCustPay;
        await customer.save();
        customerModified = true;

        // 2. Update Account
        const incFields = {};
        if (accountBalanceChange !== 0) incFields.balance = accountBalanceChange;
        if (accountRecChange !== 0) incFields.receivableAmount = accountRecChange;
        if (accountPayChange !== 0) incFields.payableAmount = accountPayChange;

        if (Object.keys(incFields).length > 0) {
            await Account.findOneAndUpdate(
                {},
                {
                    $inc: incFields,
                    $set: { updatedBy: userId },
                },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true }
            );
            accountModified = true;
        }

        // 3. Create Transaction
        createdTransaction = await Transaction.create({
            date: normalizedDate,
            custId,
            totalAmount: amount,
            transactionMode: mode,
            transactionType,
            remark: remark || "",
            settlement: {
                customerReceivableChange: Number((settlement.finalCustRec - initialRec).toFixed(2)),
                customerPayableChange: Number((settlement.finalCustPay - initialPay).toFixed(2)),
                accountBalanceChange,
                accountReceivableChange: accountRecChange,
                accountPayableChange: accountPayChange,
            },
            createdBy: userId,
        });

        await createdTransaction.populate([
            { path: "custId", select: "farmerName companyName ownerName contact address customerType" },
            { path: "createdBy", select: "name email role" },
        ]);

        return successResponse(res, 201, "Transaction added successfully.", {
            transaction: createdTransaction,
        });
    } catch (error) {
        console.error("Add Transaction Error: ", error?.message || error);

        // Compensating rollback
        try {
            if (createdTransaction?._id) {
                await Transaction.findByIdAndDelete(createdTransaction._id);
            }

            if (accountModified) {
                const reverseInc = {};
                if (accountBalanceChange !== 0) reverseInc.balance = -accountBalanceChange;
                if (accountRecChange !== 0) reverseInc.receivableAmount = -accountRecChange;
                if (accountPayChange !== 0) reverseInc.payableAmount = -accountPayChange;

                if (Object.keys(reverseInc).length > 0) {
                    await Account.updateOne({}, { $inc: reverseInc, $set: { updatedBy: userId } });
                }
            }

            if (customerModified && req.body.custId) {
                await Customer.findByIdAndUpdate(req.body.custId, {
                    $set: {
                        receivableAmount: initialRec,
                        payableAmount: initialPay,
                    },
                });
            }
        } catch (rollbackError) {
            console.error("CRITICAL: Transaction rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

export const updateTransaction = async (req, res) => {
    const transactionId = req.params.transactionId || req.params.id;
    const userId = req.user?._id || req.userId;

    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid transaction ID provided.");
    }

    let existingTransaction = null;
    let oldReversalSnapshot = null;

    try {
        const { date, custId, totalAmount, paymentMode, transactionMode, transactionType, remark } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        existingTransaction = await Transaction.findById(transactionId);
        if (!existingTransaction) {
            return errorResponse(res, 404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
        }

        // Security Check 1: Only the user who created the transaction can update it
        const creatorId = existingTransaction.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!creatorId || creatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to update this transaction. Only the creator can update it.");
        }

        // Security Check 2: Transaction can only be edited within 2 days of creation (max 48 hours)
        const creationTime = new Date(existingTransaction.createdAt || existingTransaction.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

        if (Date.now() - creationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This transaction is locked and cannot be updated after 2 days from creation.");
        }

        const targetCustomer = await Customer.findOne({ _id: custId, isDelete: false, isActive: true });
        if (!targetCustomer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Target customer not found or inactive.");
        }

        const amount = Number(Number(totalAmount || 0).toFixed(2));
        if (amount <= 0) {
            return errorResponse(res, 400, "INVALID_AMOUNT", "Transaction amount must be greater than zero.");
        }

        const mode = transactionMode || paymentMode || "Cash";

        // Prevent duplicate transaction on same date (excluding current transaction)
        const isDuplicate = await Transaction.findOne({
            _id: { $ne: transactionId },
            date: normalizedDate,
            custId,
            totalAmount: amount,
            transactionType,
            transactionMode: mode,
            createdBy: userId,
        });

        if (isDuplicate) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "Another transaction with these exact details already exists on this date.");
        }

        // =========================================================================================
        // PHASE 1: REVERT OLD TRANSACTION SETTLEMENT
        // =========================================================================================
        oldReversalSnapshot = await revertTransactionSettlement(existingTransaction, userId);

        // =========================================================================================
        // PHASE 2: APPLY NEW TRANSACTION SETTLEMENT
        // =========================================================================================
        // Re-fetch target customer to get fresh balances after Phase 1 reversal
        const freshTargetCustomer = await Customer.findById(custId);

        const settlement = calculateTransactionSettlement(freshTargetCustomer, amount, transactionType);

        // 1. Update Target Customer
        freshTargetCustomer.receivableAmount = settlement.finalCustRec;
        freshTargetCustomer.payableAmount = settlement.finalCustPay;
        await freshTargetCustomer.save();

        // 2. Update Account
        const incFields = {};
        if (settlement.accountBalanceChange !== 0) incFields.balance = settlement.accountBalanceChange;
        if (settlement.accountRecChange !== 0) incFields.receivableAmount = settlement.accountRecChange;
        if (settlement.accountPayChange !== 0) incFields.payableAmount = settlement.accountPayChange;

        if (Object.keys(incFields).length > 0) {
            await Account.findOneAndUpdate(
                {},
                {
                    $inc: incFields,
                    $set: { updatedBy: userId },
                },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true }
            );
        }

        // 3. Update Existing Transaction Document
        existingTransaction.date = normalizedDate;
        existingTransaction.custId = custId;
        existingTransaction.totalAmount = amount;
        existingTransaction.transactionMode = mode;
        existingTransaction.transactionType = transactionType;
        existingTransaction.remark = remark || "";
        existingTransaction.settlement = {
            customerReceivableChange: Number((settlement.finalCustRec - settlement.initialRec).toFixed(2)),
            customerPayableChange: Number((settlement.finalCustPay - settlement.initialPay).toFixed(2)),
            accountBalanceChange: settlement.accountBalanceChange,
            accountReceivableChange: settlement.accountRecChange,
            accountPayableChange: settlement.accountPayChange,
        };

        await existingTransaction.save();
        await existingTransaction.populate([
            { path: "custId", select: "farmerName companyName ownerName contact address customerType" },
            { path: "createdBy", select: "name email role" },
        ]);

        return successResponse(res, 200, "Transaction updated successfully.", {
            transaction: existingTransaction,
        });
    } catch (error) {
        console.error("Update Transaction Error: ", error?.message || error);

        // Compensating rollback for update failure
        try {
            if (oldReversalSnapshot && existingTransaction) {
                const oldCustomer = await Customer.findById(oldReversalSnapshot.oldCustId);
                if (oldCustomer) {
                    oldCustomer.receivableAmount = Math.max(0, Number((Number(oldCustomer.receivableAmount || 0) - oldReversalSnapshot.revCustRec).toFixed(2)));
                    oldCustomer.payableAmount = Math.max(0, Number((Number(oldCustomer.payableAmount || 0) - oldReversalSnapshot.revCustPay).toFixed(2)));
                    await oldCustomer.save();
                }

                const restoreAcctInc = {};
                if (oldReversalSnapshot.revAcctBal !== 0) restoreAcctInc.balance = -oldReversalSnapshot.revAcctBal;
                if (oldReversalSnapshot.revAcctRec !== 0) restoreAcctInc.receivableAmount = -oldReversalSnapshot.revAcctRec;
                if (oldReversalSnapshot.revAcctPay !== 0) restoreAcctInc.payableAmount = -oldReversalSnapshot.revAcctPay;

                if (Object.keys(restoreAcctInc).length > 0) {
                    await Account.updateOne({}, { $inc: restoreAcctInc, $set: { updatedBy: userId } });
                }
            }
        } catch (rollbackError) {
            console.error("CRITICAL: Update Transaction rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

export const getTransactions = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRangeResult = parseAndValidateDateRange(startDate, endDate);
        if (dateRangeResult.error) {
            const { status, code, message } = dateRangeResult.error;
            return errorResponse(res, status, code, message);
        }

        const { start, end } = dateRangeResult;

        const transactions = await Transaction.find({ date: { $gte: start, $lte: end } })
            .populate("custId", "farmerName companyName ownerName contact address customerType")
            .populate("createdBy", "name email role")
            .sort({ date: -1, createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Transactions fetched successfully.", { transactions });
    } catch (error) {
        console.error("Get Transactions Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getTransaction = async (req, res) => {
    try {
        const transactionId = req.params.transactionId || req.params.id;

        if (!mongoose.Types.ObjectId.isValid(transactionId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid transaction ID provided.");
        }

        const transaction = await Transaction.findById(transactionId)
            .populate("custId", "farmerName companyName ownerName contact address customerType")
            .populate("createdBy", "name email role")
            .lean();

        if (!transaction) {
            return errorResponse(res, 404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
        }

        return successResponse(res, 200, "Transaction fetched successfully.", { transaction });
    } catch (error) {
        console.error("Get Transaction Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const deleteTransaction = async (req, res) => {
    try {
        const transactionId = req.params.transactionId || req.params.id;
        const userId = req.user?._id || req.userId;

        if (!mongoose.Types.ObjectId.isValid(transactionId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid transaction ID provided.");
        }

        const existingTransaction = await Transaction.findById(transactionId);
        if (!existingTransaction) {
            return errorResponse(res, 404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
        }

        // Security Check 1: Only the user who created the transaction can delete it
        const creatorId = existingTransaction.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!creatorId || creatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to delete this transaction. Only the creator can delete it.");
        }

        // Security Check 2: Transaction can only be deleted within 2 days of creation (max 48 hours)
        const creationTime = new Date(existingTransaction.createdAt || existingTransaction.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

        if (Date.now() - creationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This transaction is locked and cannot be deleted after 2 days from creation.");
        }

        // Revert customer and account ledger changes
        await revertTransactionSettlement(existingTransaction, userId);

        // Delete the transaction document
        await Transaction.findByIdAndDelete(transactionId);

        return successResponse(res, 200, "Transaction deleted successfully and ledger changes reverted.");
    } catch (error) {
        console.error("Delete Transaction Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};