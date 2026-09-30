import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Attendance from "../models/attendance.model.js";
import Employee from "../models/employee.model.js";
import Payment from "../models/payment.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";

/**
 * Resolves month string (YYYY-MM) and its start/end UTC dates from query parameters.
 */
const resolveMonthRange = (query) => {
    const { startDate, endDate, paymentMonth } = query;
    if (startDate && endDate) {
        const range = parseAndValidateDateRange(startDate, endDate);
        if (range.error) return { error: range.error };
        const derivedMonth = startDate.slice(0, 7);
        return { paymentMonth: derivedMonth, monthStart: range.start, monthEnd: range.end };
    }

    let targetMonth = paymentMonth;
    if (!targetMonth) {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        targetMonth = `${year}-${month}`;
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)) {
        return {
            error: {
                status: 400,
                code: "INVALID_MONTH",
                message: "Payment month must follow the YYYY-MM format.",
            },
        };
    }

    const [yearStr, monthStr] = targetMonth.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);

    const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    return { paymentMonth: targetMonth, monthStart, monthEnd };
};

/**
 * 1) Get all active employees whose payment for the specified month is pending / not paid yet.
 */
export const getPendingSalaryEmployees = async (req, res) => {
    try {
        const monthInfo = resolveMonthRange(req.query);
        if (monthInfo.error) {
            const { status, code, message } = monthInfo.error;
            return errorResponse(res, status, code, message);
        }

        const { paymentMonth, monthStart, monthEnd } = monthInfo;

        // Find all employees who have already been paid for this month
        const existingPayments = await Payment.find({ paymentMonth }).select("empId").lean();
        const paidEmpIds = existingPayments.map((p) => p.empId.toString());

        // Get all active, non-deleted employees who are NOT in paidEmpIds
        // (Cleaners are paid as a team from Scrap Cleaning, not through payroll)
        const activeEmployees = await Employee.find({
            isActive: true,
            isDelete: false,
            employeeType: { $ne: "Cleaner" },
            _id: { $nin: paidEmpIds },
        }).lean();

        // Compute attendance and salary details for each pending employee
        const pendingEmployees = await Promise.all(
            activeEmployees.map(async (emp) => {
                const attendances = await Attendance.find({
                    empId: emp._id,
                    isDelete: false,
                    date: { $gte: monthStart, $lte: monthEnd },
                }).lean();

                let fullDays = 0;
                let halfDays = 0;
                for (const att of attendances) {
                    if (att.status === "Full Day") fullDays += 1;
                    else if (att.status === "Half Day") halfDays += 1;
                }

                const totalPayableDays = Number((fullDays + halfDays * 0.5).toFixed(1));
                const perDay = Number(emp.perDay || 0);
                const grossSalary = Number((totalPayableDays * perDay).toFixed(2));
                const standingAdvance = Number(emp.advancedAmount || 0);
                const advanceDeduction = Number(Math.min(standingAdvance, grossSalary).toFixed(2));
                const netPayableAmount = Number(Math.max(0, grossSalary - advanceDeduction).toFixed(2));

                return {
                    ...emp,
                    paymentMonth,
                    fullDays,
                    halfDays,
                    totalPayableDays,
                    grossSalary,
                    advancedAmount: advanceDeduction,
                    standingAdvance,
                    netPayableAmount,
                };
            })
        );

        return successResponse(res, 200, "Pending salary employees fetched successfully.", {
            paymentMonth,
            count: pendingEmployees.length,
            pendingEmployees,
        });
    } catch (error) {
        console.error("Get Pending Salary Employees Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

/**
 * 2) Get all employees whose payment is paid for the selected month.
 */
export const getPaidSalaryEmployees = async (req, res) => {
    try {
        const monthInfo = resolveMonthRange(req.query);
        if (monthInfo.error) {
            const { status, code, message } = monthInfo.error;
            return errorResponse(res, status, code, message);
        }

        const { paymentMonth } = monthInfo;

        const paidPayments = await Payment.find({ paymentMonth })
            .populate("empId", "employeeCode name contact adharNo panNo gender qualification perDay advancedAmount")
            .populate("createdBy", "name email role")
            .populate("transactionId")
            .sort({ createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Paid salary employees fetched successfully.", {
            paymentMonth,
            count: paidPayments.length,
            paidPayments,
        });
    } catch (error) {
        console.error("Get Paid Salary Employees Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

/**
 * 3) Make a payment to an employee.
 * Cross-checks attendance, deducts advance from employee, debits account balance, and creates Debit transaction.
 */
export const addPayment = async (req, res) => {
    let employeeModified = false;
    let accountModified = false;
    let createdTransaction = null;
    let createdPayment = null;

    let advanceDeducted = 0;
    let finalNetPayable = 0;
    const userId = req.user?._id || req.userId;

    try {
        const {
            date,
            paymentMonth,
            empId,
            totalPayableDays,
            perDay,
            advancedAmount,
            netPayableAmount,
            paymentMode,
        } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid payment date.");
        }

        const employee = await Employee.findOne({ _id: empId, isActive: true, isDelete: false });
        if (!employee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found or inactive.");
        }

        if (employee.perDay !== perDay) {
            return errorResponse(res, 404, "PERDAY_MISMATCH", `Per day amount mismatch for this employee for ${paymentMonth}.`);
        }

        // Verify payment is not already made for this month
        const isAlreadyPaid = await Payment.findOne({ empId, paymentMonth });
        if (isAlreadyPaid) {
            return errorResponse(
                res,
                409,
                "ALREADY_PAID",
                `Payment has already been processed for this employee for ${paymentMonth}.`
            );
        }

        // Verify attendance days for the payment month
        const [yearStr, monthStr] = paymentMonth.split("-");
        const year = Number(yearStr);
        const month = Number(monthStr);

        const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
        const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

        const attendances = await Attendance.find({
            empId,
            isDelete: false,
            date: { $gte: monthStart, $lte: monthEnd },
        }).lean();

        let actualFullDays = 0;
        let actualHalfDays = 0;
        for (const att of attendances) {
            if (att.status === "Full Day") actualFullDays += 1;
            else if (att.status === "Half Day") actualHalfDays += 1;
        }

        const actualPayableDays = Number((actualFullDays + actualHalfDays * 0.5).toFixed(1));
        const submittedDays = Number(totalPayableDays);

        if (Math.abs(submittedDays - actualPayableDays) > 0.01) {
            return errorResponse(
                res,
                400,
                "ATTENDANCE_MISMATCH",
                `Payable days mismatch for ${paymentMonth}. Actual attendance: ${actualPayableDays} days (Full: ${actualFullDays}, Half: ${actualHalfDays}), Submitted: ${submittedDays} days.`
            );
        }

        const submittedRate = Number(perDay);
        const grossSalary = Number((submittedDays * submittedRate).toFixed(2));
        const requestedAdvance = Number(Number(advancedAmount || 0).toFixed(2));

        // DEF-003: Strictly validate netPayableAmount to prevent arbitrary client payout overrides
        const expectedNet = Number(Math.max(0, grossSalary - requestedAdvance).toFixed(2));
        if (netPayableAmount !== undefined && netPayableAmount !== null) {
            const submittedNet = Number(Number(netPayableAmount).toFixed(2));
            if (Math.abs(submittedNet - expectedNet) > 0.01) {
                return errorResponse(
                    res,
                    400,
                    "INVALID_NET_PAYABLE",
                    `Net payable amount mismatch. Expected: ₹${expectedNet}, Submitted: ₹${submittedNet}.`
                );
            }
        }

        // DEF-002: Actual advance deducted cannot exceed standing advance on employee profile
        const advanceBalanceBefore = Number(Number(employee.advancedAmount || 0).toFixed(2));
        advanceDeducted = Math.min(advanceBalanceBefore, requestedAdvance, grossSalary);
        finalNetPayable = Number(Number(netPayableAmount ?? expectedNet).toFixed(2));

        // 1. Deduct advance from employee profile if advance was applied
        if (advanceDeducted > 0) {
            employee.advancedAmount = Math.max(0, Number((employee.advancedAmount - advanceDeducted).toFixed(2)));
            await employee.save();
            employeeModified = true;
        }

        // 2. Deduct physical cash from Account balance if net salary > 0
        if (finalNetPayable > 0) {
            await Account.findOneAndUpdate(
                {},
                {
                    $inc: { balance: -finalNetPayable, receivableAmount: -advanceDeducted },
                    $set: { updatedBy: userId },
                },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
            );
            accountModified = true;

            // 3. Create Debit Transaction for physical cash paid
            createdTransaction = await Transaction.create({
                date: normalizedDate,
                empId,
                totalAmount: finalNetPayable,
                transactionMode: paymentMode || "Cash",
                transactionType: "Debit",
                remark: `Salary payment for ${employee.name} (${paymentMonth})${advanceDeducted > 0 ? ` after advance deduction of ₹${advanceDeducted}` : ""}`,
                createdBy: userId,
            });
        }

        // 4. Create Payment Document
        createdPayment = await Payment.create({
            date: normalizedDate,
            paymentMonth,
            empId,
            totalPayableDays: submittedDays,
            fullDays: actualFullDays,
            halfDays: actualHalfDays,
            perDay: submittedRate,
            grossSalary,
            advancedAmount: advanceDeducted,
            advanceBalanceBefore,
            netPayableAmount: finalNetPayable,
            paymentMode,
            transactionId: createdTransaction?._id || null,
            createdBy: userId,
        });

        await createdPayment.populate([
            { path: "empId", select: "employeeCode name contact adharNo panNo gender qualification perDay advancedAmount" },
            { path: "createdBy", select: "name email role" },
            { path: "transactionId" },
        ]);

        return successResponse(res, 201, "Employee payment processed successfully.", {
            payment: createdPayment,
            transaction: createdTransaction || null,
        });
    } catch (error) {
        console.error("Add Payment Error: ", error?.message || error);

        // Compensating rollback
        try {
            if (createdPayment?._id) {
                await Payment.findByIdAndDelete(createdPayment._id);
            }

            if (createdTransaction?._id) {
                await Transaction.findByIdAndDelete(createdTransaction._id);
            }

            if (accountModified && finalNetPayable > 0) {
                await Account.updateOne({}, { $inc: { balance: finalNetPayable }, $set: { updatedBy: userId } });
            }

            if (employeeModified && req.body.empId && advanceDeducted > 0) {
                await Employee.findByIdAndUpdate(req.body.empId, {
                    $inc: { advancedAmount: advanceDeducted },
                });
            }
        } catch (rollbackError) {
            console.error("CRITICAL: Payment rollback failed: ", rollbackError?.message || rollbackError);
        }

        if (error?.code === 11000) {
            return errorResponse(res, 409, "ALREADY_PAID", "Payment already processed for this employee for this month.");
        }

        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", error?.message || "Something went wrong.");
    }
};

/**
 * 4) Get all payments of selected date or date range.
 */
export const getPayments = async (req, res) => {
    try {
        const { date, startDate, endDate } = req.query;

        let query = {};
        if (startDate && endDate) {
            const dateRangeResult = parseAndValidateDateRange(startDate, endDate);
            if (dateRangeResult.error) {
                const { status, code, message } = dateRangeResult.error;
                return errorResponse(res, status, code, message);
            }
            query.date = { $gte: dateRangeResult.start, $lte: dateRangeResult.end };
        } else if (date) {
            const normalizedDate = normalizeToUtcMidnight(date);
            if (!normalizedDate) {
                return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
            }
            const nextDay = new Date(normalizedDate);
            nextDay.setUTCDate(nextDay.getUTCDate() + 1);
            query.date = { $gte: normalizedDate, $lt: nextDay };
        }

        const payments = await Payment.find(query)
            .populate("empId", "employeeCode name contact adharNo panNo gender qualification perDay advancedAmount")
            .populate("createdBy", "name email role")
            .populate("transactionId")
            .sort({ date: -1, createdAt: -1 })
            .lean();

        return successResponse(res, 200, "Payments fetched successfully.", {
            count: payments.length,
            payments,
        });
    } catch (error) {
        console.error("Get Payments Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

/**
 * 5) Get payment using paymentId.
 */
export const getPayment = async (req, res) => {
    try {
        const { paymentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(paymentId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
        }

        const payment = await Payment.findById(paymentId)
            .populate("empId", "employeeCode name contact adharNo panNo gender qualification perDay advancedAmount")
            .populate("createdBy", "name email role")
            .populate("transactionId")
            .lean();

        if (!payment) {
            return errorResponse(res, 404, "PAYMENT_NOT_FOUND", "Payment record not found.");
        }

        return successResponse(res, 200, "Payment fetched successfully.", { payment });
    } catch (error) {
        console.error("Get Payment Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
}
/**
 * 6) Update payment: Reverts previous financial & advance impact, validates attendance & new month,
 * applies new salary calculation, updates account balance, updates linked transaction, and updates Payment.
 * Allowed only for creator and within 2 days from creation.
 */
export const updatePayment = async (req, res) => {
    const { paymentId } = req.params;
    const userId = req.user?._id || req.userId;

    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
    }

    try {
        const existingPayment = await Payment.findById(paymentId);
        if (!existingPayment) {
            return errorResponse(res, 404, "PAYMENT_NOT_FOUND", "Payment record not found.");
        }

        // Security Check 1: Only the user who created the payment can update it
        const creatorId = existingPayment.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!creatorId || creatorId !== requestingUserId) {
            return errorResponse(
                res,
                403,
                "FORBIDDEN",
                "You are not authorized to update this payment. Only the creator can update it."
            );
        }

        // Security Check 2: Payment can only be updated within 2 days of creation (max 48 hours)
        const creationTime = new Date(existingPayment.createdAt || existingPayment.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

        if (Date.now() - creationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(
                res,
                403,
                "BILL_LOCKED",
                "This payment is locked and cannot be edited after 2 days from creation."
            );
        }

        const {
            date,
            paymentMonth,
            empId,
            totalPayableDays,
            perDay,
            advancedAmount,
            netPayableAmount,
            paymentMode,
            remark,
        } = req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid payment date.");
        }

        const targetEmpId = empId || existingPayment.empId;
        const targetPaymentMonth = paymentMonth || existingPayment.paymentMonth;

        // Check duplicate if employee or payment month changed
        const isDuplicate = await Payment.findOne({
            empId: targetEmpId,
            paymentMonth: targetPaymentMonth,
            _id: { $ne: paymentId },
        });

        if (isDuplicate) {
            return errorResponse(
                res,
                409,
                "ALREADY_PAID",
                `Payment has already been processed for this employee for ${targetPaymentMonth}.`
            );
        }

        const targetEmployee = await Employee.findOne({ _id: targetEmpId, isActive: true, isDelete: false });
        if (!targetEmployee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Target employee not found or inactive.");
        }

        // Verify attendance for target payment month
        const [yearStr, monthStr] = targetPaymentMonth.split("-");
        const year = Number(yearStr);
        const month = Number(monthStr);

        const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
        const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

        const attendances = await Attendance.find({
            empId: targetEmpId,
            isDelete: false,
            date: { $gte: monthStart, $lte: monthEnd },
        }).lean();

        let actualFullDays = 0;
        let actualHalfDays = 0;
        for (const att of attendances) {
            if (att.status === "Full Day") actualFullDays += 1;
            else if (att.status === "Half Day") actualHalfDays += 1;
        }

        const actualPayableDays = Number((actualFullDays + actualHalfDays * 0.5).toFixed(1));
        const submittedDays = Number(totalPayableDays);

        if (Math.abs(submittedDays - actualPayableDays) > 0.01) {
            return errorResponse(
                res,
                400,
                "ATTENDANCE_MISMATCH",
                `Payable days mismatch for ${targetPaymentMonth}. Actual attendance: ${actualPayableDays} days (Full: ${actualFullDays}, Half: ${actualHalfDays}), Submitted: ${submittedDays} days.`
            );
        }

        const submittedRate = Number(perDay);
        const newGrossSalary = Number((submittedDays * submittedRate).toFixed(2));

        // Advance calculation
        const isSameEmp = existingPayment.empId.toString() === targetEmpId.toString();
        const availableAdvance = isSameEmp
            ? Number((targetEmployee.advancedAmount + existingPayment.advancedAmount).toFixed(2))
            : Number(targetEmployee.advancedAmount.toFixed(2));

        const requestedAdvance = Number(Number(advancedAmount || 0).toFixed(2));
        const newDeductedAdvance = Math.min(availableAdvance, requestedAdvance, newGrossSalary);
        const expectedNet = Number(Math.max(0, newGrossSalary - requestedAdvance).toFixed(2));

        if (netPayableAmount !== undefined && netPayableAmount !== null) {
            const submittedNet = Number(Number(netPayableAmount).toFixed(2));
            if (Math.abs(submittedNet - expectedNet) > 0.01 && Math.abs(submittedNet - Math.max(0, newGrossSalary - newDeductedAdvance)) > 0.01) {
                return errorResponse(
                    res,
                    400,
                    "INVALID_NET_PAYABLE",
                    `Net payable amount mismatch. Expected: ₹${expectedNet}, Submitted: ₹${submittedNet}.`
                );
            }
        }

        const newFinalNetPayable = Number(Number(netPayableAmount ?? expectedNet).toFixed(2));

        // Account balance check
        const currentAccount = await Account.findOne({});
        const accountBalanceAfterOldRefund = (currentAccount?.balance || 0) + existingPayment.netPayableAmount;
        if (accountBalanceAfterOldRefund < newFinalNetPayable) {
            return errorResponse(
                res,
                400,
                "INSUFFICIENT_BALANCE",
                "Insufficient account balance to process updated salary payment."
            );
        }

        // Apply employee advance adjustments
        if (!isSameEmp) {
            // Restore advance on old employee
            if (existingPayment.advancedAmount > 0) {
                await Employee.findByIdAndUpdate(existingPayment.empId, {
                    $inc: { advancedAmount: existingPayment.advancedAmount },
                });
            }
            // Deduct advance on new employee
            if (newDeductedAdvance > 0) {
                targetEmployee.advancedAmount = Math.max(
                    0,
                    Number((targetEmployee.advancedAmount - newDeductedAdvance).toFixed(2))
                );
                await targetEmployee.save();
            }
        } else {
            // Same employee: adjust by the net delta
            const netAdvanceDelta = existingPayment.advancedAmount - newDeductedAdvance;
            if (netAdvanceDelta !== 0) {
                targetEmployee.advancedAmount = Math.max(
                    0,
                    Number((targetEmployee.advancedAmount + netAdvanceDelta).toFixed(2))
                );
                await targetEmployee.save();
            }
        }

        // Apply account balance delta: cash refunded from old minus cash paid in new
        const netCashDelta = existingPayment.netPayableAmount - newFinalNetPayable;
        if (netCashDelta !== 0) {
            await Account.updateOne(
                {},
                {
                    $inc: { balance: netCashDelta },
                    $set: { updatedBy: userId },
                }
            );
        }

        // Sync linked Transaction
        let updatedTransactionId = existingPayment.transactionId;

        if (existingPayment.transactionId) {
            if (newFinalNetPayable > 0) {
                await Transaction.findByIdAndUpdate(existingPayment.transactionId, {
                    date: normalizedDate,
                    empId: targetEmpId,
                    totalAmount: newFinalNetPayable,
                    transactionMode: paymentMode || "Cash",
                    transactionType: "Debit",
                    remark:
                        remark ||
                        `Salary payment for ${targetEmployee.name} (${targetPaymentMonth})${newDeductedAdvance > 0 ? ` after advance deduction of ₹${newDeductedAdvance}` : ""}`,
                    updatedBy: userId,
                });
            } else {
                // Net is 0: delete transaction
                await Transaction.findByIdAndDelete(existingPayment.transactionId);
                updatedTransactionId = null;
            }
        } else if (newFinalNetPayable > 0) {
            // No previous transaction but new net > 0: create transaction
            const newTxn = await Transaction.create({
                date: normalizedDate,
                empId: targetEmpId,
                totalAmount: newFinalNetPayable,
                transactionMode: paymentMode || "Cash",
                transactionType: "Debit",
                remark:
                    remark ||
                    `Salary payment for ${targetEmployee.name} (${targetPaymentMonth})${newDeductedAdvance > 0 ? ` after advance deduction of ₹${newDeductedAdvance}` : ""}`,
                createdBy: userId,
            });
            updatedTransactionId = newTxn._id;
        }

        // Update Payment document
        existingPayment.date = normalizedDate;
        existingPayment.paymentMonth = targetPaymentMonth;
        existingPayment.empId = targetEmpId;
        existingPayment.totalPayableDays = submittedDays;
        existingPayment.fullDays = actualFullDays;
        existingPayment.halfDays = actualHalfDays;
        existingPayment.perDay = submittedRate;
        existingPayment.grossSalary = newGrossSalary;
        existingPayment.advancedAmount = newDeductedAdvance;
        existingPayment.advanceBalanceBefore = availableAdvance;
        existingPayment.netPayableAmount = newFinalNetPayable;
        existingPayment.paymentMode = paymentMode;
        existingPayment.transactionId = updatedTransactionId;
        if (remark !== undefined) existingPayment.remark = remark;

        await existingPayment.save();

        await existingPayment.populate([
            { path: "empId", select: "employeeCode name contact adharNo panNo gender qualification perDay advancedAmount" },
            { path: "createdBy", select: "name email role" },
            { path: "transactionId" },
        ]);

        return successResponse(res, 200, "Employee payment updated successfully.", {
            payment: existingPayment,
        });
    } catch (error) {
        console.error("Update Payment Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

/**
 * 7) Delete payment, refund account balance, restore employee advance, and delete linked transaction.
 * Allowed only for creator and within 2 days from creation.
 */
export const deletePayment = async (req, res) => {
    try {
        const { paymentId } = req.params;
        const userId = req.user?._id || req.userId;

        if (!mongoose.Types.ObjectId.isValid(paymentId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
        }

        const existingPayment = await Payment.findById(paymentId);
        if (!existingPayment) {
            return errorResponse(res, 404, "PAYMENT_NOT_FOUND", "Payment record not found.");
        }

        // Security Check 1: Only the user who created the payment can delete it
        const creatorId = existingPayment.createdBy?.toString();
        const requestingUserId = userId?.toString();

        if (!creatorId || creatorId !== requestingUserId) {
            return errorResponse(res, 403, "FORBIDDEN", "You are not authorized to delete this payment. Only the creator can delete it.");
        }

        // Security Check 2: Payment can only be deleted within 2 days of creation (max 48 hours)
        const creationTime = new Date(existingPayment.createdAt || existingPayment.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

        if (Date.now() - creationTime > MAX_EDIT_WINDOW_MS) {
            return errorResponse(res, 403, "BILL_LOCKED", "This payment is locked and cannot be deleted after 2 days from creation.");
        }

        // 1. Refund physical cash to Account balance
        if (existingPayment.netPayableAmount > 0) {
            await Account.updateOne(
                {},
                {
                    $inc: { balance: existingPayment.netPayableAmount, receivableAmount: +existingPayment.advancedAmount },
                    $set: { updatedBy: userId },
                }
            );
        }

        // 2. Restore deducted advance on Employee profile
        if (existingPayment.advancedAmount > 0) {
            await Employee.findByIdAndUpdate(existingPayment.empId, {
                $inc: { advancedAmount: existingPayment.advancedAmount },
            });
        }

        // 3. Delete linked Transaction
        if (existingPayment.transactionId) {
            await Transaction.findByIdAndDelete(existingPayment.transactionId);
        }

        // 4. Delete Payment document
        await Payment.findByIdAndDelete(paymentId);

        return successResponse(res, 200, "Payment deleted successfully and ledger changes reverted.");
    } catch (error) {
        console.error("Delete Payment Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};
