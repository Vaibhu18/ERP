import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Customer from "../models/customer.model.js";
import Purchase from "../models/purchase.model.js";
import Transaction from "../models/transaction.model.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";
import { errorResponse, successResponse } from "../utils/response.js";

/**
 * Calculates financial balance deltas and transaction requirements for a purchase.
 */
export const calculatePurchaseSettlement = (customer, totalAmount, isPaid, transactionMode, remark) => {
    let rawRec = Number((Number(customer.receivableAmount) || 0).toFixed(2));
    let rawPay = Number((Number(customer.payableAmount) || 0).toFixed(2));

    // Resolve legacy dual balances to net
    if (rawRec > 0 && rawPay > 0) {
        if (rawRec >= rawPay) {
            rawRec = Number((rawRec - rawPay).toFixed(2));
            rawPay = 0;
        } else {
            rawPay = Number((rawPay - rawRec).toFixed(2));
            rawRec = 0;
        }
    }

    const initialRec = rawRec;
    const initialPay = rawPay;

    let finalCustRec = 0;
    let finalCustPay = 0;
    let accountBalanceChange = 0;
    let accountRecChange = 0;
    let accountPayChange = 0;
    let transactionData = null;

    if (initialRec > 0) {
        // Case 1: Customer has prior Receivable
        if (!isPaid) {
            const offset = Number(Math.min(initialRec, totalAmount).toFixed(2));
            const remaining = Number((totalAmount - offset).toFixed(2));

            finalCustRec = Number((initialRec - offset).toFixed(2));
            finalCustPay = Number((initialPay + remaining).toFixed(2));

            accountBalanceChange = 0;
            accountRecChange = -offset;
            accountPayChange = +remaining;
            transactionData = null;
        } else {
            finalCustRec = 0;
            finalCustPay = initialPay; // 0
            accountRecChange = -initialRec;
            accountPayChange = 0;

            if (initialRec > totalAmount) {
                const cashDiff = Number((initialRec - totalAmount).toFixed(2));
                accountBalanceChange = +cashDiff;
                transactionData = {
                    transactionType: "Credit",
                    totalAmount: cashDiff,
                    remark: remark || "Purchase settlement - customer paid remaining balance",
                };
            } else if (initialRec < totalAmount) {
                const cashDiff = Number((totalAmount - initialRec).toFixed(2));
                accountBalanceChange = -cashDiff;
                transactionData = {
                    transactionType: "Debit",
                    totalAmount: cashDiff,
                    remark: remark || "Purchase payment - settled remaining balance",
                };
            } else {
                accountBalanceChange = 0;
                transactionData = null;
            }
        }
    } else {
        // Case 2: Customer has prior Payable or Zero Balance
        if (!isPaid) {
            finalCustRec = 0;
            finalCustPay = Number((initialPay + totalAmount).toFixed(2));

            accountBalanceChange = 0;
            accountRecChange = 0;
            accountPayChange = +totalAmount;
            transactionData = null;
        } else {
            finalCustRec = 0;
            finalCustPay = initialPay;

            if (totalAmount > 0) {
                accountBalanceChange = -totalAmount;
                accountRecChange = 0;
                accountPayChange = 0;
                transactionData = {
                    transactionType: "Debit",
                    totalAmount,
                    remark: remark || "Purchase payment",
                };
            } else {
                accountBalanceChange = 0;
                accountRecChange = 0;
                accountPayChange = 0;
                transactionData = null;
            }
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
        transactionData,
    };
};

/**
 * Completely reverts the financial impact of an existing purchase.
 */
export const revertPurchaseSettlement = async (existingPurchase, userId) => {
    const oldCustId = existingPurchase.custId?._id?.toString() || existingPurchase.custId?.toString();
    const oldSettlement = existingPurchase.settlement || {};

    let oldTransaction = null;
    if (oldSettlement.transactionId) {
        oldTransaction = await Transaction.findById(oldSettlement.transactionId);
    } else {
        oldTransaction = await Transaction.findOne({
            custId: oldCustId,
            date: existingPurchase.date,
            createdBy: existingPurchase.createdBy,
        });
    }

    let revCustRec = -(oldSettlement.customerReceivableChange || 0);
    let revCustPay = -(oldSettlement.customerPayableChange || 0);
    let revAcctBal = -(oldSettlement.accountBalanceChange || 0);
    let revAcctRec = -(oldSettlement.accountReceivableChange || 0);
    let revAcctPay = -(oldSettlement.accountPayableChange || 0);

    // Fallback if legacy record had no settlement object saved
    if (
        !oldSettlement.customerReceivableChange &&
        !oldSettlement.customerPayableChange &&
        !oldSettlement.accountBalanceChange &&
        !oldSettlement.accountRecChange &&
        !oldSettlement.accountPayChange
    ) {
        if (existingPurchase.isPaid) {
            if (oldTransaction) {
                if (oldTransaction.transactionType === "Credit") {
                    revAcctBal = -oldTransaction.totalAmount;
                    revCustRec = +(existingPurchase.totalAmount + oldTransaction.totalAmount);
                    revAcctRec = +(existingPurchase.totalAmount + oldTransaction.totalAmount);
                } else {
                    revAcctBal = +oldTransaction.totalAmount;
                    revCustRec = +(existingPurchase.totalAmount - oldTransaction.totalAmount);
                    revAcctRec = +(existingPurchase.totalAmount - oldTransaction.totalAmount);
                }
            } else {
                revCustRec = +existingPurchase.totalAmount;
                revAcctRec = +existingPurchase.totalAmount;
            }
        } else {
            revCustPay = -existingPurchase.totalAmount;
            revAcctPay = -existingPurchase.totalAmount;
        }
    }

    // 1. Revert Old Customer balances
    const oldCustomer = await Customer.findById(oldCustId);
    if (oldCustomer) {
        oldCustomer.receivableAmount = Math.max(0, Number((Number(oldCustomer.receivableAmount || 0) + revCustRec).toFixed(2)));
        oldCustomer.payableAmount = Math.max(0, Number((Number(oldCustomer.payableAmount || 0) + revCustPay).toFixed(2)));
        await oldCustomer.save();
    }

    // 2. Revert Account increments
    const revInc = {};
    if (revAcctBal !== 0) revInc.balance = revAcctBal;
    if (revAcctRec !== 0) revInc.receivableAmount = revAcctRec;
    if (revAcctPay !== 0) revInc.payableAmount = revAcctPay;

    if (Object.keys(revInc).length > 0) {
        await Account.findOneAndUpdate(
            {},
            { $inc: revInc, $set: { updatedBy: userId } },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );
    }

    // 3. Delete Old Transaction
    if (oldTransaction?._id) {
        await Transaction.findByIdAndDelete(oldTransaction._id);
    }

    return {
        oldCustId,
        revCustRec,
        revCustPay,
        revAcctBal,
        revAcctRec,
        revAcctPay,
        deletedTransaction: oldTransaction,
    };
};

export const addPurchase = async (req, res) => {
    let customerModified = false;
    let accountModified = false;
    let createdTransaction = null;
    let createdPurchase = null;

    let initialRec = 0;
    let initialPay = 0;
    let accountBalanceChange = 0;
    let accountRecChange = 0;
    let accountPayChange = 0;

    const userId = req.user?._id || req.userId;

    try {
        const { date, custId, billType, products, discount, isPaid, transactionMode, remark } = req.body;
        const currentBillType = billType || "Normal";

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const customer = await Customer.findOne({ _id: custId, isDelete: false, isActive: true });
        if (!customer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found or inactive.");
        }

        // Calculate item totals and raw bill total
        let rawTotal = 0;
        const processedProducts = products.map((item) => {
            const itemAmount = Number(item.amount) || 0;
            const itemRate = Number(item.rate) || 0;
            const itemCgst = currentBillType === "GST" ? Number(item.cgst ?? item.CGST ?? 0) : 0;
            const itemSgst = currentBillType === "GST" ? Number(item.sgst ?? item.SGST ?? 0) : 0;
            const subTotal = Number((itemAmount * itemRate).toFixed(2));
            const cgstAmount = Number(((subTotal * itemCgst) / 100).toFixed(2));
            const sgstAmount = Number(((subTotal * itemSgst) / 100).toFixed(2));
            const itemTotal = Number((subTotal + cgstAmount + sgstAmount).toFixed(2));
            rawTotal += itemTotal;
            return {
                productName: item.productName,
                amount: itemAmount,
                rate: itemRate,
                cgst: itemCgst,
                sgst: itemSgst,
                subTotal: subTotal,
                total: itemTotal,
            };
        });

        const discountAmount = Number(Number(discount || 0).toFixed(2));
        const totalAmount = Number(Math.max(0, rawTotal - discountAmount).toFixed(2));

        // Duplicate purchase prevention
        const isAlreadyPurchase = await Purchase.findOne({
            date: normalizedDate,
            custId,
            totalAmount,
            createdBy: userId,
        });

        if (isAlreadyPurchase) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A purchase with these details already exists on this date.");
        }

        // Run settlement calculation
        const settlement = calculatePurchaseSettlement(customer, totalAmount, isPaid, transactionMode, remark);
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

        // 3. Create Transaction if cash was moved
        if (settlement.transactionData && settlement.transactionData.totalAmount > 0) {
            createdTransaction = await Transaction.create({
                date: normalizedDate,
                custId,
                totalAmount: settlement.transactionData.totalAmount,
                transactionMode: transactionMode || "Cash",
                transactionType: settlement.transactionData.transactionType,
                remark: settlement.transactionData.remark,
                createdBy: userId,
            });
        }

        // 4. Create Purchase Bill with settlement metadata
        createdPurchase = await Purchase.create({
            date: normalizedDate,
            custId,
            billType: currentBillType,
            products: processedProducts,
            discount: discountAmount,
            totalAmount,
            isPaid,
            transactionMode: isPaid ? transactionMode : undefined,
            remark: remark || "",
            settlement: {
                customerReceivableChange: Number((settlement.finalCustRec - initialRec).toFixed(2)),
                customerPayableChange: Number((settlement.finalCustPay - initialPay).toFixed(2)),
                accountBalanceChange,
                accountReceivableChange: accountRecChange,
                accountPayableChange: accountPayChange,
                transactionId: createdTransaction?._id || null,
            },
            createdBy: userId,
        });

        await createdPurchase.populate("custId", "farmerName companyName ownerName contact address customerType");

        return successResponse(res, 201, "Purchase added successfully.", {
            purchase: createdPurchase,
            transaction: createdTransaction || null,
        });
    } catch (error) {
        console.error("Add Purchase Error: ", error?.message || error);

        // Compensating rollback
        try {
            if (createdPurchase?._id) {
                await Purchase.findByIdAndDelete(createdPurchase._id);
            }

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
            console.error("CRITICAL: Purchase rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

export const updatePurchase = async (req, res) => {
    const { purchaseId } = req.params;
    const userId = req.user?._id || req.userId;

    if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid purchase ID provided.");
    }

    let existingPurchase = null;
    let oldReversalSnapshot = null;

    try {
        const { date, custId, billType, products, discount, isPaid, transactionMode, remark } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        existingPurchase = await Purchase.findById(purchaseId);
        if (!existingPurchase) {
            return errorResponse(res, 404, "PURCHASE_NOT_FOUND", "Purchase bill not found.");
        }

        const currentBillType = billType || existingPurchase.billType || "Normal";

        // Security Check 1: Only the user who created the bill can update it
        const billCreatorId = existingPurchase.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!billCreatorId || billCreatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to update this purchase bill. Only the creator can update it.");
        }

        // Security Check 2: Bill can only be edited within 2 days of creation (max 48 hours)
        const billCreationTime = new Date(existingPurchase.createdAt || existingPurchase.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000; // 2 days in milliseconds

        if (Date.now() - billCreationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This purchase bill is locked and cannot be updated after 2 days from creation.");
        }

        const targetCustomer = await Customer.findOne({ _id: custId, isDelete: false, isActive: true });
        if (!targetCustomer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Target customer not found or inactive.");
        }

        // Calculate new item totals and net bill total
        let rawTotal = 0;
        const processedProducts = products.map((item) => {
            const itemAmount = Number(item.amount) || 0;
            const itemRate = Number(item.rate) || 0;
            const itemCgst = currentBillType === "GST" ? Number(item.cgst ?? item.CGST ?? 0) : 0;
            const itemSgst = currentBillType === "GST" ? Number(item.sgst ?? item.SGST ?? 0) : 0;
            const subTotal = Number((itemAmount * itemRate).toFixed(2));
            const cgstAmount = Number(((subTotal * itemCgst) / 100).toFixed(2));
            const sgstAmount = Number(((subTotal * itemSgst) / 100).toFixed(2));
            const itemTotal = Number((subTotal + cgstAmount + sgstAmount).toFixed(2));
            rawTotal += itemTotal;
            return {
                productName: item.productName,
                amount: itemAmount,
                rate: itemRate,
                cgst: itemCgst,
                sgst: itemSgst,
                subTotal: subTotal,
                total: itemTotal,
            };
        });

        const discountAmount = Number(Number(discount || 0).toFixed(2));
        const totalAmount = Number(Math.max(0, rawTotal - discountAmount).toFixed(2));

        // Duplicate purchase prevention (exclude current bill)
        const isDuplicate = await Purchase.findOne({
            _id: { $ne: purchaseId },
            date: normalizedDate,
            custId,
            totalAmount,
            createdBy: userId,
        });

        if (isDuplicate) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "Another purchase with these details already exists on this date.");
        }

        // =========================================================================================
        // PHASE 1: REVERT OLD PURCHASE STATE
        // =========================================================================================
        oldReversalSnapshot = await revertPurchaseSettlement(existingPurchase, userId);

        // =========================================================================================
        // PHASE 2: APPLY NEW PURCHASE STATE
        // =========================================================================================
        // Re-fetch target customer to get fresh balances after Phase 1 reversal
        const freshTargetCustomer = await Customer.findById(custId);

        const settlement = calculatePurchaseSettlement(freshTargetCustomer, totalAmount, isPaid, transactionMode, remark);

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

        // 3. Create New Transaction if cash was moved
        let newTransaction = null;
        if (settlement.transactionData && settlement.transactionData.totalAmount > 0) {
            newTransaction = await Transaction.create({
                date: normalizedDate,
                custId,
                totalAmount: settlement.transactionData.totalAmount,
                transactionMode: transactionMode || "Cash",
                transactionType: settlement.transactionData.transactionType,
                remark: settlement.transactionData.remark,
                createdBy: userId,
            });
        }

        // 4. Update Existing Purchase Document
        existingPurchase.date = normalizedDate;
        existingPurchase.custId = custId;
        existingPurchase.billType = currentBillType;
        existingPurchase.products = processedProducts;
        existingPurchase.discount = discountAmount;
        existingPurchase.totalAmount = totalAmount;
        existingPurchase.isPaid = isPaid;
        existingPurchase.transactionMode = isPaid ? transactionMode : undefined;
        existingPurchase.remark = remark || "";
        existingPurchase.settlement = {
            customerReceivableChange: Number((settlement.finalCustRec - settlement.initialRec).toFixed(2)),
            customerPayableChange: Number((settlement.finalCustPay - settlement.initialPay).toFixed(2)),
            accountBalanceChange: settlement.accountBalanceChange,
            accountReceivableChange: settlement.accountRecChange,
            accountPayableChange: settlement.accountPayChange,
            transactionId: newTransaction?._id || null,
        };

        await existingPurchase.save();
        await existingPurchase.populate("custId", "farmerName companyName ownerName contact address customerType");

        return successResponse(res, 200, "Purchase updated successfully.", {
            purchase: existingPurchase,
            transaction: newTransaction || null,
        });
    } catch (error) {
        console.error("Update Purchase Error: ", error?.message || error);

        // Compensating rollback for update failure
        try {
            if (oldReversalSnapshot && existingPurchase) {
                // Restore old state back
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

                if (oldReversalSnapshot.deletedTransaction) {
                    const dt = oldReversalSnapshot.deletedTransaction;
                    await Transaction.create({
                        _id: dt._id,
                        date: dt.date,
                        custId: dt.custId,
                        totalAmount: dt.totalAmount,
                        transactionMode: dt.transactionMode,
                        transactionType: dt.transactionType,
                        remark: dt.remark,
                        createdBy: dt.createdBy,
                    });
                }
            }
        } catch (rollbackError) {
            console.error("CRITICAL: Update Purchase rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

export const getPurchases = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRangeResult = parseAndValidateDateRange(startDate, endDate);
        if (dateRangeResult.error) {
            const { status, code, message } = dateRangeResult.error;
            return errorResponse(res, status, code, message);
        }

        const { start, end } = dateRangeResult;

        const purchases = await Purchase.find({ date: { $gte: start, $lte: end } })
            .populate("custId", "farmerName companyName ownerName contact address customerType")
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .sort({ date: -1, createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Purchases fetched successfully.", { purchases });
    } catch (error) {
        console.error("Get Purchases Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getPurchase = async (req, res) => {
    try {
        const purchaseId = req.params.purchaseId || req.params.id;

        if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid purchase ID provided.");
        }

        const purchase = await Purchase.findById(purchaseId)
            .populate("custId", "farmerName companyName ownerName contact address customerType")
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .lean();

        if (!purchase) {
            return errorResponse(res, 404, "PURCHASE_NOT_FOUND", "Purchase bill not found.");
        }

        return successResponse(res, 200, "Purchase fetched successfully.", { purchase });
    } catch (error) {
        console.error("Get Purchase Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const deletePurchase = async (req, res) => {
    try {
        const purchaseId = req.params.purchaseId || req.params.id;
        const userId = req.user?._id || req.userId;

        if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid purchase ID provided.");
        }

        const existingPurchase = await Purchase.findById(purchaseId);
        if (!existingPurchase) {
            return errorResponse(res, 404, "PURCHASE_NOT_FOUND", "Purchase bill not found.");
        }

        // Security Check 1: Only the user who created the bill can delete it
        const billCreatorId = existingPurchase.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!billCreatorId || billCreatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to delete this purchase bill. Only the creator can delete it.");
        }

        // Security Check 2: Bill can only be deleted within 2 days of creation (max 48 hours)
        const billCreationTime = new Date(existingPurchase.createdAt || existingPurchase.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000; // 2 days in milliseconds

        if (Date.now() - billCreationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This purchase bill is locked and cannot be deleted after 2 days from creation.");
        }

        // Revert all changes made during purchase creation
        await revertPurchaseSettlement(existingPurchase, userId);

        // Delete the purchase record
        await Purchase.findByIdAndDelete(purchaseId);

        return successResponse(res, 200, "Purchase bill deleted successfully and ledger changes reverted.");
    } catch (error) {
        console.error("Delete Purchase Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const addPurches = addPurchase;
export const updatePurches = updatePurchase;
export const getAllPurchases = getPurchases;