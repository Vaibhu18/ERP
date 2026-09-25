import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Customer from "../models/customer.model.js";
import Product from "../models/product.model.js";
import Sell from "../models/sell.model.js";
import Store from "../models/store.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";

/**
 * Pure calculation function for Sell Bill Financial Settlement.
 *
 * Rules:
 * 1. Customer has prior payable (Company owes Customer money):
 *    - Offsets existing company debt against the sale bill:
 *      offset = Math.min(initialPay, billTotal)
 *      finalCustPay = initialPay - offset
 *      accountPayChange = -offset
 *    - If remaining bill > 0:
 *      - If isPaid === true:
 *          Customer pays remainder on the spot:
 *          accountBalanceChange = +remainingBill
 *          Transaction: Credit remainingBill
 *      - If isPaid === false:
 *          Customer leaves remainder unpaid:
 *          finalCustRec = initialRec + remainingBill
 *          accountRecChange = +remainingBill
 *
 * 2. Customer has prior receivable or zero balance (Customer owes Company or 0/0):
 *    - If isPaid === true:
 *        Customer pays full bill on the spot:
 *        accountBalanceChange = +billTotal
 *        Transaction: Credit billTotal
 *        Customer prior receivable remains intact.
 *    - If isPaid === false:
 *        Customer leaves bill unpaid:
 *        finalCustRec = initialRec + billTotal
 *        accountRecChange = +billTotal
 */
export const calculateSellSettlement = (customer, totalAmount, isPaid, transactionMode, remark) => {
    const initialRec = Number(customer?.receivableAmount || 0);
    const initialPay = Number(customer?.payableAmount || 0);
    const billTotal = Number(totalAmount || 0);

    let finalCustRec = initialRec;
    let finalCustPay = initialPay;
    let accountBalanceChange = 0;
    let accountRecChange = 0;
    let accountPayChange = 0;
    let transactionData = null;

    if (initialPay > 0) {
        const offset = Math.min(initialPay, billTotal);
        finalCustPay = Number((initialPay - offset).toFixed(2));
        accountPayChange = -offset;

        const remainingBill = Number((billTotal - offset).toFixed(2));

        if (remainingBill > 0) {
            if (isPaid) {
                accountBalanceChange = remainingBill;
                transactionData = {
                    totalAmount: remainingBill,
                    transactionType: "Credit",
                    remark: remark || "Payment received for sale bill",
                };
            } else {
                finalCustRec = Number((initialRec + remainingBill).toFixed(2));
                accountRecChange = remainingBill;
            }
        }
    } else if (initialRec > 0) {
        if (isPaid) {
            // Customer pays for the current sale bill on the spot
            // Prior receivable remains unchanged on the customer's account
            finalCustRec = initialRec;
            accountRecChange = 0;
            accountBalanceChange = billTotal;
            transactionData = {
                totalAmount: billTotal,
                transactionType: "Credit",
                remark: remark || "Payment received for sale bill",
            };
        } else {
            // Customer leaves bill unpaid: debt accumulates
            finalCustRec = Number((initialRec + billTotal).toFixed(2));
            accountRecChange = billTotal;
        }
    } else {
        if (isPaid) {
            accountBalanceChange = billTotal;
            transactionData = {
                totalAmount: billTotal,
                transactionType: "Credit",
                remark: remark || "Payment received for sale bill",
            };
        } else {
            finalCustRec = Number((initialRec + billTotal).toFixed(2));
            accountRecChange = billTotal;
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
 * Reverts all ledger, inventory, and transaction changes from an existing Sell bill.
 * Used during Phase 1 of updateSell and during deleteSell.
 */
export const revertSellSettlement = async (existingSell, userId) => {
    const oldCustId = existingSell.custId?._id || existingSell.custId;

    // 1. Revert Customer balances
    const revCustRec = -(existingSell.settlement?.customerReceivableChange || 0);
    const revCustPay = -(existingSell.settlement?.customerPayableChange || 0);

    const oldCustomer = await Customer.findById(oldCustId);
    if (oldCustomer) {
        oldCustomer.receivableAmount = Math.max(0, Number((Number(oldCustomer.receivableAmount || 0) + revCustRec).toFixed(2)));
        oldCustomer.payableAmount = Math.max(0, Number((Number(oldCustomer.payableAmount || 0) + revCustPay).toFixed(2)));
        await oldCustomer.save();
    }

    // 2. Revert Account increments
    const revAcctBal = -(existingSell.settlement?.accountBalanceChange || 0);
    const revAcctRec = -(existingSell.settlement?.accountReceivableChange || 0);
    const revAcctPay = -(existingSell.settlement?.accountPayableChange || 0);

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

    // 3. Revert Store inventory (refund sold product quantities/weights back to Store)
    if (Array.isArray(existingSell.products) && existingSell.products.length > 0) {
        for (const item of existingSell.products) {
            const prodId = item.productId?._id || item.productId;
            const amount = item.unit === "QTY" ? Number(item.quantity) : Number(item.weight);
            if (prodId && amount > 0) {
                await Store.findOneAndUpdate(
                    { productId: prodId },
                    {
                        $inc: { availableStock: amount },
                        $set: { updatedBy: userId },
                    }
                );
            }
        }
    }

    // 4. Delete Transaction if one was created
    let oldTransaction = null;
    const oldTxnId = existingSell.settlement?.transactionId;
    if (oldTxnId) {
        oldTransaction = await Transaction.findById(oldTxnId);
        if (oldTransaction) {
            await Transaction.findByIdAndDelete(oldTxnId);
        }
    }

    return {
        oldCustId,
        revCustRec,
        revCustPay,
        revAcctBal,
        revAcctRec,
        revAcctPay,
        oldProducts: existingSell.products,
        deletedTransaction: oldTransaction,
    };
};

export const addSell = async (req, res) => {
    let customerModified = false;
    let accountModified = false;
    const deductedProducts = [];
    let createdTransaction = null;
    let createdSell = null;

    let initialRec = 0;
    let initialPay = 0;
    let accountBalanceChange = 0;
    let accountRecChange = 0;
    let accountPayChange = 0;

    const userId = req.user?._id || req.userId;

    try {
        const { date, custId, products, discount, isPaid, transactionMode, remark } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const customer = await Customer.findOne({ _id: custId, isDelete: false, isActive: true });
        if (!customer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found or inactive.");
        }

        // Verify all products exist and are active
        const processedProducts = [];
        let rawTotal = 0;

        for (const item of products) {
            const product = await Product.findOne({ _id: item.productId, isDelete: false, isActive: true });
            if (!product) {
                return errorResponse(res, 404, "PRODUCT_NOT_FOUND", `Product with ID '${item.productId}' not found or inactive.`);
            }

            if (product.unit !== item.unit) {
                return errorResponse(
                    res,
                    400,
                    "UNIT_MISMATCH",
                    `Unit mismatch for '${product.name}'. Product unit is '${product.unit}', but received '${item.unit}'.`
                );
            }

            const itemQty = Number(item.quantity) || 0;
            const itemWeight = Number(item.weight) || 0;
            const itemRate = Number(item.rate) || 0;
            const itemAmount = item.unit === "QTY" ? itemQty : itemWeight;
            const itemTotal = Number((itemAmount * itemRate).toFixed(2));

            rawTotal += itemTotal;
            processedProducts.push({
                productId: item.productId,
                productName: product.name,
                unit: item.unit,
                quantity: itemQty,
                weight: itemWeight,
                rate: itemRate,
                total: itemTotal,
            });
        }

        const discountAmount = Number(Number(discount || 0).toFixed(2));
        const totalAmount = Number(Math.max(0, rawTotal - discountAmount).toFixed(2));

        // Duplicate sell prevention
        const isDuplicate = await Sell.findOne({
            date: normalizedDate,
            custId,
            totalAmount,
            createdBy: userId,
        });

        if (isDuplicate) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A sale bill with these details already exists on this date.");
        }

        // 1. Atomically deduct stock from Store for all products
        for (const item of processedProducts) {
            const requiredAmount = item.unit === "QTY" ? item.quantity : item.weight;
            const updatedStore = await Store.findOneAndUpdate(
                {
                    productId: item.productId,
                    availableStock: { $gte: requiredAmount },
                },
                {
                    $inc: { availableStock: -requiredAmount },
                    $set: { updatedBy: userId },
                },
                { returnDocument: "after" }
            );

            if (!updatedStore) {
                // Rollback already deducted items in this request
                for (const deducted of deductedProducts) {
                    await Store.findOneAndUpdate(
                        { productId: deducted.productId },
                        {
                            $inc: { availableStock: deducted.amount },
                            $set: { updatedBy: userId },
                        }
                    );
                }
                const currentStore = await Store.findOne({ productId: item.productId }).lean();
                const availableStock = currentStore ? currentStore.availableStock : 0;
                return errorResponse(
                    res,
                    400,
                    "INSUFFICIENT_STOCK",
                    `Insufficient stock for product '${item.productName}'. Available: ${availableStock}, Required: ${requiredAmount}.`
                );
            }

            deductedProducts.push({ productId: item.productId, amount: requiredAmount });
        }

        // 2. Run financial settlement calculation
        const settlement = calculateSellSettlement(customer, totalAmount, isPaid, transactionMode, remark);
        initialRec = settlement.initialRec;
        initialPay = settlement.initialPay;
        accountBalanceChange = settlement.accountBalanceChange;
        accountRecChange = settlement.accountRecChange;
        accountPayChange = settlement.accountPayChange;

        // 3. Update Customer balances
        customer.receivableAmount = settlement.finalCustRec;
        customer.payableAmount = settlement.finalCustPay;
        await customer.save();
        customerModified = true;

        // 4. Update Account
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

        // 5. Create Transaction if cash was received (Credit)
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

        // 6. Create Sell Bill with settlement snapshot
        createdSell = await Sell.create({
            date: normalizedDate,
            custId,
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

        await createdSell.populate([
            { path: "custId", select: "farmerName companyName ownerName contact address customerType" },
            { path: "products.productId", select: "name unit" },
        ]);

        return successResponse(res, 201, "Sale bill created successfully.", {
            sell: createdSell,
            transaction: createdTransaction || null,
        });
    } catch (error) {
        console.error("Add Sell Error: ", error?.message || error);

        // Compensating rollback
        try {
            if (createdSell?._id) {
                await Sell.findByIdAndDelete(createdSell._id);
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

            // Refund deducted stock
            for (const item of deductedProducts) {
                await Store.findOneAndUpdate(
                    { productId: item.productId },
                    {
                        $inc: { availableStock: item.amount },
                        $set: { updatedBy: userId },
                    }
                );
            }
        } catch (rollbackError) {
            console.error("CRITICAL: Sell rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

export const updateSell = async (req, res) => {
    const sellId = req.params.sellId || req.params.id;
    const userId = req.user?._id || req.userId;

    if (!mongoose.Types.ObjectId.isValid(sellId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid sale bill ID provided.");
    }

    let existingSell = null;
    let oldReversalSnapshot = null;
    const newlyDeductedProducts = [];

    try {
        const { date, custId, products, discount, isPaid, transactionMode, remark } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        existingSell = await Sell.findById(sellId);
        if (!existingSell) {
            return errorResponse(res, 404, "SELL_NOT_FOUND", "Sale bill not found.");
        }

        // Security Check 1: Only the user who created the bill can update it
        const billCreatorId = existingSell.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!billCreatorId || billCreatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to update this sale bill. Only the creator can update it.");
        }

        // Security Check 2: Bill can only be edited within 2 days of creation (max 48 hours)
        const billCreationTime = new Date(existingSell.createdAt || existingSell.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

        if (Date.now() - billCreationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This sale bill is locked and cannot be updated after 2 days from creation.");
        }

        const targetCustomer = await Customer.findOne({ _id: custId, isDelete: false, isActive: true });
        if (!targetCustomer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Target customer not found or inactive.");
        }

        // Verify all new products
        const processedProducts = [];
        let rawTotal = 0;

        for (const item of products) {
            const product = await Product.findOne({ _id: item.productId, isDelete: false, isActive: true });
            if (!product) {
                return errorResponse(res, 404, "PRODUCT_NOT_FOUND", `Product with ID '${item.productId}' not found or inactive.`);
            }

            if (product.unit !== item.unit) {
                return errorResponse(
                    res,
                    400,
                    "UNIT_MISMATCH",
                    `Unit mismatch for '${product.name}'. Product unit is '${product.unit}', but received '${item.unit}'.`
                );
            }

            const itemQty = Number(item.quantity) || 0;
            const itemWeight = Number(item.weight) || 0;
            const itemRate = Number(item.rate) || 0;
            const itemAmount = item.unit === "QTY" ? itemQty : itemWeight;
            const itemTotal = Number((itemAmount * itemRate).toFixed(2));

            rawTotal += itemTotal;
            processedProducts.push({
                productId: item.productId,
                productName: product.name,
                unit: item.unit,
                quantity: itemQty,
                weight: itemWeight,
                rate: itemRate,
                total: itemTotal,
            });
        }

        const discountAmount = Number(Number(discount || 0).toFixed(2));
        const totalAmount = Number(Math.max(0, rawTotal - discountAmount).toFixed(2));

        // Duplicate sell check (excluding current bill)
        const isDuplicate = await Sell.findOne({
            _id: { $ne: sellId },
            date: normalizedDate,
            custId,
            totalAmount,
            createdBy: userId,
        });

        if (isDuplicate) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "Another sale bill with these details already exists on this date.");
        }

        // =========================================================================================
        // PHASE 1: REVERT OLD SELL STATE (refund old stock, restore customer, restore account, delete old txn)
        // =========================================================================================
        oldReversalSnapshot = await revertSellSettlement(existingSell, userId);

        // =========================================================================================
        // PHASE 2: APPLY NEW SELL STATE
        // =========================================================================================
        // 1. Atomically deduct new stock from Store (now that old stock is refunded)
        for (const item of processedProducts) {
            const requiredAmount = item.unit === "QTY" ? item.quantity : item.weight;
            const updatedStore = await Store.findOneAndUpdate(
                {
                    productId: item.productId,
                    availableStock: { $gte: requiredAmount },
                },
                {
                    $inc: { availableStock: -requiredAmount },
                    $set: { updatedBy: userId },
                },
                { returnDocument: "after" }
            );

            if (!updatedStore) {
                const currentStore = await Store.findOne({ productId: item.productId }).lean();
                const availableStock = currentStore ? currentStore.availableStock : 0;
                throw new Error(`INSUFFICIENT_STOCK: Insufficient stock for product '${item.productName}'. Available: ${availableStock}, Required: ${requiredAmount}.`);
            }

            newlyDeductedProducts.push({ productId: item.productId, amount: requiredAmount });
        }

        // 3. Re-fetch target customer to get fresh balances after Phase 1 reversal
        const freshTargetCustomer = await Customer.findById(custId);

        const settlement = calculateSellSettlement(freshTargetCustomer, totalAmount, isPaid, transactionMode, remark);

        // 4. Update Target Customer
        freshTargetCustomer.receivableAmount = settlement.finalCustRec;
        freshTargetCustomer.payableAmount = settlement.finalCustPay;
        await freshTargetCustomer.save();

        // 5. Update Account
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

        // 6. Create New Transaction if cash was received (Credit)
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

        // 7. Update Existing Sell Document
        existingSell.date = normalizedDate;
        existingSell.custId = custId;
        existingSell.products = processedProducts;
        existingSell.discount = discountAmount;
        existingSell.totalAmount = totalAmount;
        existingSell.isPaid = isPaid;
        existingSell.transactionMode = isPaid ? transactionMode : undefined;
        existingSell.remark = remark || "";
        existingSell.settlement = {
            customerReceivableChange: Number((settlement.finalCustRec - settlement.initialRec).toFixed(2)),
            customerPayableChange: Number((settlement.finalCustPay - settlement.initialPay).toFixed(2)),
            accountBalanceChange: settlement.accountBalanceChange,
            accountReceivableChange: settlement.accountRecChange,
            accountPayableChange: settlement.accountPayChange,
            transactionId: newTransaction?._id || null,
        };

        await existingSell.save();
        await existingSell.populate([
            { path: "custId", select: "farmerName companyName ownerName contact address customerType" },
            { path: "products.productId", select: "name unit" },
        ]);

        return successResponse(res, 200, "Sale bill updated successfully.", {
            sell: existingSell,
            transaction: newTransaction || null,
        });
    } catch (error) {
        console.error("Update Sell Error: ", error?.message || error);

        // Compensating rollback for update failure
        try {
            // Revert any newly deducted stock
            for (const item of newlyDeductedProducts) {
                await Store.findOneAndUpdate(
                    { productId: item.productId },
                    {
                        $inc: { availableStock: item.amount },
                        $set: { updatedBy: userId },
                    }
                );
            }

            // Restore Phase 1 state back if old state was reversed
            if (oldReversalSnapshot && existingSell) {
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

                // Re-deduct old store stock
                if (Array.isArray(oldReversalSnapshot.oldProducts)) {
                    for (const item of oldReversalSnapshot.oldProducts) {
                        const prodId = item.productId?._id || item.productId;
                        const amount = item.unit === "QTY" ? Number(item.quantity) : Number(item.weight);
                        if (prodId && amount > 0) {
                            await Store.findOneAndUpdate(
                                { productId: prodId },
                                { $inc: { availableStock: -amount }, $set: { updatedBy: userId } }
                            );
                        }
                    }
                }

                // Restore old transaction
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
            console.error("CRITICAL: Update Sell rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error.message?.startsWith("INSUFFICIENT_STOCK:")) {
            const msg = error.message.replace("INSUFFICIENT_STOCK: ", "");
            return errorResponse(res, 400, "INSUFFICIENT_STOCK", msg);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_EXISTS", "A duplicate entry already exists.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

export const getSells = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRangeResult = parseAndValidateDateRange(startDate, endDate);
        if (dateRangeResult.error) {
            const { status, code, message } = dateRangeResult.error;
            return errorResponse(res, status, code, message);
        }

        const { start, end } = dateRangeResult;

        const sells = await Sell.find({ date: { $gte: start, $lte: end } })
            .populate("custId", "farmerName companyName ownerName contact address customerType")
            .populate("products.productId", "name unit")
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .sort({ date: -1, createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Sale bills fetched successfully.", { sells });
    } catch (error) {
        console.error("Get Sells Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getSell = async (req, res) => {
    try {
        const sellId = req.params.sellId || req.params.id;

        if (!mongoose.Types.ObjectId.isValid(sellId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid sale bill ID provided.");
        }

        const sell = await Sell.findById(sellId)
            .populate("custId", "farmerName companyName ownerName contact address customerType")
            .populate("products.productId", "name unit")
            .populate("createdBy", "name email role")
            .populate("settlement.transactionId")
            .lean();

        if (!sell) {
            return errorResponse(res, 404, "SELL_NOT_FOUND", "Sale bill not found.");
        }

        return successResponse(res, 200, "Sale bill fetched successfully.", { sell });
    } catch (error) {
        console.error("Get Sell Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const deleteSell = async (req, res) => {
    try {
        const sellId = req.params.sellId || req.params.id;
        const userId = req.user?._id || req.userId;

        if (!mongoose.Types.ObjectId.isValid(sellId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid sale bill ID provided.");
        }

        const existingSell = await Sell.findById(sellId);
        if (!existingSell) {
            return errorResponse(res, 404, "SELL_NOT_FOUND", "Sale bill not found.");
        }

        // Security Check 1: Only the user who created the bill can delete it
        const billCreatorId = existingSell.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!billCreatorId || billCreatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to delete this sale bill. Only the creator can delete it.");
        }

        // Security Check 2: Bill can only be deleted within 2 days of creation (max 48 hours)
        const billCreationTime = new Date(existingSell.createdAt || existingSell.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

        if (Date.now() - billCreationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This sale bill is locked and cannot be deleted after 2 days from creation.");
        }

        // Revert all ledger, inventory, and transaction changes
        await revertSellSettlement(existingSell, userId);

        // Delete the sale bill document
        await Sell.findByIdAndDelete(sellId);

        return successResponse(res, 200, "Sale bill deleted successfully and all changes reverted.");
    } catch (error) {
        console.error("Delete Sell Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const addSale = addSell;
export const updateSale = updateSell;
export const getAllSells = getSells;
export const getSale = getSell;
export const deleteSale = deleteSell;