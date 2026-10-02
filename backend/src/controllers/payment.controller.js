import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Attendance from "../models/attendance.model.js";
import Employee from "../models/employee.model.js";
import Payment from "../models/payment.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange, istMonthString } from "../utils/date.js";
import { round2 } from "../services/ledger.service.js";
import { sendError } from "../services/bill.service.js";
import { queueVoucherEmail, queueVoucherEmailFrom, snapshotVoucher } from "../services/email.service.js";
import { HttpError, withTransaction } from "../utils/transaction.js";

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

    // Default to the current month in India, not the server's (UTC) month
    const targetMonth = paymentMonth || istMonthString();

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

const EMPLOYEE_POPULATE = "employeeCode name contact adharNo panNo gender qualification perDay advancedAmount";

const monthBounds = (paymentMonth) => {
    const [year, month] = paymentMonth.split("-").map(Number);
    return {
        monthStart: new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0)),
        monthEnd: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
    };
};

/** Full / half days an employee actually worked in a month, from attendance. */
const attendanceDays = async (empId, paymentMonth, session) => {
    const { monthStart, monthEnd } = monthBounds(paymentMonth);
    const attendances = await Attendance.find({
        empId,
        isDelete: false,
        date: { $gte: monthStart, $lte: monthEnd },
    })
        .session(session)
        .lean();

    let fullDays = 0;
    let halfDays = 0;
    for (const att of attendances) {
        if (att.status === "Full Day") fullDays += 1;
        else if (att.status === "Half Day") halfDays += 1;
    }
    return { fullDays, halfDays, payableDays: Number((fullDays + halfDays * 0.5).toFixed(1)) };
};

/** Rejects a submitted day count that disagrees with the recorded attendance. */
const assertDaysMatch = (paymentMonth, attendance, submittedDays) => {
    if (Math.abs(submittedDays - attendance.payableDays) > 0.01) {
        throw new HttpError(
            400,
            "ATTENDANCE_MISMATCH",
            `Payable days mismatch for ${paymentMonth}. Actual attendance: ${attendance.payableDays} days (Full: ${attendance.fullDays}, Half: ${attendance.halfDays}), Submitted: ${submittedDays} days.`
        );
    }
};

/**
 * Salary maths shared by add and update. The advance recovered can never exceed what the employee
 * actually owes or the gross salary; asking for more is rejected instead of silently underpaying.
 */
const computeSalary = ({ days, perDay, requestedAdvance, availableAdvance, submittedNet }) => {
    const grossSalary = round2(days * perDay);
    const requested = round2(requestedAdvance || 0);

    if (requested > availableAdvance + 0.01) {
        throw new HttpError(
            400,
            "INVALID_ADVANCE",
            `Advance deduction (₹${requested}) is more than the employee's outstanding advance (₹${availableAdvance}).`
        );
    }

    const advanceDeducted = round2(Math.min(availableAdvance, requested, grossSalary));
    const netPayable = round2(Math.max(0, grossSalary - advanceDeducted));

    if (submittedNet !== undefined && submittedNet !== null) {
        const submitted = round2(submittedNet);
        if (Math.abs(submitted - netPayable) > 0.01) {
            throw new HttpError(
                400,
                "INVALID_NET_PAYABLE",
                `Net payable amount mismatch. Expected: ₹${netPayable}, Submitted: ₹${submitted}.`
            );
        }
    }

    return { grossSalary, advanceDeducted, netPayable };
};

/**
 * Moves the company totals for a salary payment: cash leaves the account and the recovered advance
 * reduces the staff-advance receivable. The receivable moves whenever an advance is recovered, even
 * when the advance covers the whole salary and no cash is paid.
 */
const adjustAccount = async ({ balance = 0, receivable = 0 }, userId, session) => {
    const inc = {};
    if (round2(balance) !== 0) inc.balance = round2(balance);
    if (round2(receivable) !== 0) inc.receivableAmount = round2(receivable);
    if (Object.keys(inc).length === 0) return;

    await Account.findOneAndUpdate(
        {},
        { $inc: inc, $set: { updatedBy: userId } },
        { upsert: true, setDefaultsOnInsert: true, session }
    );
};

const salaryRemark = (employee, paymentMonth, advanceDeducted) =>
    `Salary payment for ${employee.name} (${paymentMonth})${advanceDeducted > 0 ? ` after advance deduction of ₹${advanceDeducted}` : ""}`;

const sendPaymentError = (res, error, context) => {
    if (error?.code === 11000) {
        return errorResponse(res, 409, "ALREADY_PAID", "Payment already processed for this employee for this month.");
    }
    return sendError(res, error, context);
};

/**
 * 3) Make a payment to an employee.
 * Cross-checks attendance, deducts advance from employee, debits account balance, and creates Debit transaction.
 * Everything is committed together or not at all.
 */
export const addPayment = async (req, res) => {
    const userId = req.user?._id || req.userId;

    try {
        const { date, paymentMonth, empId, totalPayableDays, perDay, advancedAmount, netPayableAmount, paymentMode } =
            req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid payment date.");
        }

        const { paymentId, transaction } = await withTransaction(async (session) => {
            const employee = await Employee.findOne({ _id: empId, isActive: true, isDelete: false }).session(session);
            if (!employee) {
                throw new HttpError(404, "EMPLOYEE_NOT_FOUND", "Employee not found or inactive.");
            }

            if (Number(employee.perDay) !== Number(perDay)) {
                throw new HttpError(400, "PERDAY_MISMATCH", `Per day amount mismatch for this employee for ${paymentMonth}.`);
            }

            if (await Payment.exists({ empId, paymentMonth }).session(session)) {
                throw new HttpError(
                    409,
                    "ALREADY_PAID",
                    `Payment has already been processed for this employee for ${paymentMonth}.`
                );
            }

            const attendance = await attendanceDays(empId, paymentMonth, session);
            const submittedDays = Number(totalPayableDays);
            assertDaysMatch(paymentMonth, attendance, submittedDays);

            const advanceBalanceBefore = round2(employee.advancedAmount || 0);
            const { grossSalary, advanceDeducted, netPayable } = computeSalary({
                days: submittedDays,
                perDay: Number(perDay),
                requestedAdvance: advancedAmount,
                availableAdvance: advanceBalanceBefore,
                submittedNet: netPayableAmount,
            });

            if (advanceDeducted > 0) {
                employee.advancedAmount = Math.max(0, round2(employee.advancedAmount - advanceDeducted));
                await employee.save({ session });
            }

            await adjustAccount({ balance: -netPayable, receivable: -advanceDeducted }, userId, session);

            let createdTransaction = null;
            if (netPayable > 0) {
                [createdTransaction] = await Transaction.create(
                    [
                        {
                            date: normalizedDate,
                            empId,
                            totalAmount: netPayable,
                            transactionMode: paymentMode || "Cash",
                            transactionType: "Debit",
                            remark: salaryRemark(employee, paymentMonth, advanceDeducted),
                            createdBy: userId,
                        },
                    ],
                    { session }
                );
            }

            const [createdPayment] = await Payment.create(
                [
                    {
                        date: normalizedDate,
                        paymentMonth,
                        empId,
                        totalPayableDays: submittedDays,
                        fullDays: attendance.fullDays,
                        halfDays: attendance.halfDays,
                        perDay: Number(perDay),
                        grossSalary,
                        advancedAmount: advanceDeducted,
                        advanceBalanceBefore,
                        netPayableAmount: netPayable,
                        paymentMode,
                        transactionId: createdTransaction?._id || null,
                        createdBy: userId,
                    },
                ],
                { session }
            );

            return { paymentId: createdPayment._id, transaction: createdTransaction };
        });

        queueVoucherEmail("SALARY", paymentId);

        const payment = await Payment.findById(paymentId)
            .populate("empId", EMPLOYEE_POPULATE)
            .populate("createdBy", "name email role")
            .populate("transactionId");

        return successResponse(res, 201, "Employee payment processed successfully.", {
            payment,
            transaction: transaction || null,
        });
    } catch (error) {
        return sendPaymentError(res, error, "Add Payment");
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

const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

/** Only the creator may change a payment, and only within 2 days of creating it. */
const assertCanModify = (payment, userId, action) => {
    const creatorId = payment.createdBy?.toString();
    if (!creatorId || creatorId !== userId?.toString()) {
        throw new HttpError(
            403,
            "FORBIDDEN",
            `You are not authorized to ${action} this payment. Only the creator can ${action} it.`
        );
    }

    const creationTime = new Date(payment.createdAt || payment.date).getTime();
    if (Date.now() - creationTime > MAX_EDIT_WINDOW_MS) {
        throw new HttpError(
            403,
            "BILL_LOCKED",
            `This payment is locked and cannot be ${action === "update" ? "edited" : "deleted"} after 2 days from creation.`
        );
    }
};

/**
 * 6) Update payment: Reverts previous financial & advance impact, validates attendance & new month,
 * applies new salary calculation, updates account balance, updates linked transaction, and updates Payment.
 * Allowed only for creator and within 2 days from creation. Committed together or not at all.
 */
export const updatePayment = async (req, res) => {
    const { paymentId } = req.params;
    const userId = req.user?._id || req.userId;

    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
    }

    try {
        const { date, paymentMonth, empId, totalPayableDays, perDay, advancedAmount, netPayableAmount, paymentMode, remark } =
            req.body;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid payment date.");
        }

        await withTransaction(async (session) => {
            const existingPayment = await Payment.findById(paymentId).session(session);
            if (!existingPayment) {
                throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment record not found.");
            }
            assertCanModify(existingPayment, userId, "update");

            const targetEmpId = empId || existingPayment.empId;
            const targetPaymentMonth = paymentMonth || existingPayment.paymentMonth;

            const isDuplicate = await Payment.exists({
                empId: targetEmpId,
                paymentMonth: targetPaymentMonth,
                _id: { $ne: paymentId },
            }).session(session);
            if (isDuplicate) {
                throw new HttpError(
                    409,
                    "ALREADY_PAID",
                    `Payment has already been processed for this employee for ${targetPaymentMonth}.`
                );
            }

            const targetEmployee = await Employee.findOne({ _id: targetEmpId, isActive: true, isDelete: false }).session(
                session
            );
            if (!targetEmployee) {
                throw new HttpError(404, "EMPLOYEE_NOT_FOUND", "Target employee not found or inactive.");
            }

            const attendance = await attendanceDays(targetEmpId, targetPaymentMonth, session);
            const submittedDays = Number(totalPayableDays);
            assertDaysMatch(targetPaymentMonth, attendance, submittedDays);

            // The advance this payment already recovered is available again when the same employee is re-paid
            const isSameEmp = existingPayment.empId.toString() === targetEmpId.toString();
            const availableAdvance = round2(
                (targetEmployee.advancedAmount || 0) + (isSameEmp ? existingPayment.advancedAmount || 0 : 0)
            );

            const { grossSalary, advanceDeducted, netPayable } = computeSalary({
                days: submittedDays,
                perDay: Number(perDay),
                requestedAdvance: advancedAmount,
                availableAdvance,
                submittedNet: netPayableAmount,
            });

            // Account balance check
            const currentAccount = await Account.findOne({}).session(session).lean();
            const balanceAfterOldRefund = (currentAccount?.balance || 0) + existingPayment.netPayableAmount;
            if (balanceAfterOldRefund < netPayable) {
                throw new HttpError(
                    400,
                    "INSUFFICIENT_BALANCE",
                    "Insufficient account balance to process updated salary payment."
                );
            }

            // Employee advance adjustments
            if (!isSameEmp) {
                if (existingPayment.advancedAmount > 0) {
                    await Employee.findByIdAndUpdate(
                        existingPayment.empId,
                        { $inc: { advancedAmount: existingPayment.advancedAmount } },
                        { session }
                    );
                }
                if (advanceDeducted > 0) {
                    targetEmployee.advancedAmount = Math.max(0, round2(targetEmployee.advancedAmount - advanceDeducted));
                    await targetEmployee.save({ session });
                }
            } else {
                const netAdvanceDelta = round2(existingPayment.advancedAmount - advanceDeducted);
                if (netAdvanceDelta !== 0) {
                    targetEmployee.advancedAmount = Math.max(0, round2(targetEmployee.advancedAmount + netAdvanceDelta));
                    await targetEmployee.save({ session });
                }
            }

            // Cash refunded from the old payment minus cash paid in the new one; the staff-advance
            // receivable moves by the same amount as the employee's advance did
            await adjustAccount(
                {
                    balance: existingPayment.netPayableAmount - netPayable,
                    receivable: existingPayment.advancedAmount - advanceDeducted,
                },
                userId,
                session
            );

            // Sync linked Transaction
            const transactionRemark = remark || salaryRemark(targetEmployee, targetPaymentMonth, advanceDeducted);
            let updatedTransactionId = existingPayment.transactionId;

            if (existingPayment.transactionId) {
                if (netPayable > 0) {
                    await Transaction.findByIdAndUpdate(
                        existingPayment.transactionId,
                        {
                            date: normalizedDate,
                            empId: targetEmpId,
                            totalAmount: netPayable,
                            transactionMode: paymentMode || "Cash",
                            transactionType: "Debit",
                            remark: transactionRemark,
                        },
                        { session }
                    );
                } else {
                    await Transaction.findByIdAndDelete(existingPayment.transactionId, { session });
                    updatedTransactionId = null;
                }
            } else if (netPayable > 0) {
                const [newTxn] = await Transaction.create(
                    [
                        {
                            date: normalizedDate,
                            empId: targetEmpId,
                            totalAmount: netPayable,
                            transactionMode: paymentMode || "Cash",
                            transactionType: "Debit",
                            remark: transactionRemark,
                            createdBy: userId,
                        },
                    ],
                    { session }
                );
                updatedTransactionId = newTxn._id;
            }

            existingPayment.date = normalizedDate;
            existingPayment.paymentMonth = targetPaymentMonth;
            existingPayment.empId = targetEmpId;
            existingPayment.totalPayableDays = submittedDays;
            existingPayment.fullDays = attendance.fullDays;
            existingPayment.halfDays = attendance.halfDays;
            existingPayment.perDay = Number(perDay);
            existingPayment.grossSalary = grossSalary;
            existingPayment.advancedAmount = advanceDeducted;
            existingPayment.advanceBalanceBefore = availableAdvance;
            existingPayment.netPayableAmount = netPayable;
            existingPayment.paymentMode = paymentMode;
            existingPayment.transactionId = updatedTransactionId;
            if (remark !== undefined) existingPayment.remark = remark;

            await existingPayment.save({ session });
        });

        queueVoucherEmail("SALARY", paymentId, { action: "updated" });

        const payment = await Payment.findById(paymentId)
            .populate("empId", EMPLOYEE_POPULATE)
            .populate("createdBy", "name email role")
            .populate("transactionId");

        return successResponse(res, 200, "Employee payment updated successfully.", { payment });
    } catch (error) {
        return sendPaymentError(res, error, "Update Payment");
    }
};

/**
 * 7) Delete payment, refund account balance, restore employee advance, and delete linked transaction.
 * Allowed only for creator and within 2 days from creation. Committed together or not at all.
 */
export const deletePayment = async (req, res) => {
    const { paymentId } = req.params;
    const userId = req.user?._id || req.userId;

    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
    }

    try {
        // The record is gone once deleted, so capture what the email needs first
        const snapshot = await snapshotVoucher("SALARY", paymentId);
        await withTransaction(async (session) => {
            const existingPayment = await Payment.findById(paymentId).session(session);
            if (!existingPayment) {
                throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment record not found.");
            }
            assertCanModify(existingPayment, userId, "delete");

            // Cash comes back, and the staff-advance receivable is restored even when the advance
            // covered the whole salary and no cash was paid
            await adjustAccount(
                { balance: existingPayment.netPayableAmount, receivable: existingPayment.advancedAmount },
                userId,
                session
            );

            if (existingPayment.advancedAmount > 0) {
                await Employee.findByIdAndUpdate(
                    existingPayment.empId,
                    { $inc: { advancedAmount: existingPayment.advancedAmount } },
                    { session }
                );
            }

            if (existingPayment.transactionId) {
                await Transaction.findByIdAndDelete(existingPayment.transactionId, { session });
            }

            await Payment.findByIdAndDelete(paymentId, { session });
        });
        queueVoucherEmailFrom(snapshot, { action: "deleted" });

        return successResponse(res, 200, "Payment deleted successfully and ledger changes reverted.");
    } catch (error) {
        return sendError(res, error, "Delete Payment");
    }
};
