import "../models/customer.model.js"; // registered for populate()
import "../models/employee.model.js"; // registered for populate()
import "../models/cleaningTeam.model.js"; // registered for populate()
import CleaningPayment from "../models/cleaningPayment.model.js";
import EmployeeAdvance from "../models/employeeAdvance.model.js";
import Expense from "../models/expense.model.js";
import LedgerEntry from "../models/ledgerEntry.model.js";
import Payment from "../models/payment.model.js";
import Transaction from "../models/transaction.model.js";
import { round2, shortDocNo } from "./ledger.service.js";
import { amountInWords, formatDateIN, formatDrCr, formatINR } from "./emailTemplates/emailTokens.js";
import { customerName } from "./emailTemplates/saleBillTemplate.js";

/**
 * Turns a recorded money movement into the plain `voucher` object that
 * emailTemplates/voucherTemplate.js renders. Every describe* function is synchronous and works on
 * already-loaded data, so a voucher can also be captured before a record is deleted.
 */

const present = (items) => items.filter((item) => item && item.value !== undefined && item.value !== null && item.value !== "");

const grandTotal = (label, amount) => ({ rows: [], grand: { label, value: formatINR(amount) } });

const monthLabel = (month = "") => {
    const [year, mon] = month.split("-").map(Number);
    if (!year || !mon) return month;
    return new Date(Date.UTC(year, mon - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
};

const SETTLED_LABELS = { SALE: "Sale bill", PURCHASE: "Purchase bill", OPENING: "Opening balance", RECEIPT: "Receipt", PAYMENT: "Payment" };

// ---------------------------------------------------------------------------------------------
// Party receipt / payment (Transactions page)
// ---------------------------------------------------------------------------------------------

/** `txn` has `custId` populated; `entry` is its ledger entry (omit for a deleted record: its balances no longer apply). */
export const describePartyTransaction = (txn, entry = null) => {
    const customer = txn.custId || {};
    const name = customerName(customer);
    const isReceipt = txn.transactionType === "Credit";
    const title = isReceipt ? "RECEIPT VOUCHER" : "PAYMENT VOUCHER";
    const amount = round2(txn.totalAmount);
    const settled = (entry?.allocations || []).map((a) => `${SETTLED_LABELS[a.docType] || a.docType} ${a.docNo} · ${formatINR(a.amount)}`);
    const advance = entry ? round2(Math.abs(entry.outstanding || 0)) : 0;

    return {
        title,
        number: shortDocNo(txn._id),
        date: formatDateIN(txn.date),
        meta: [{ label: "Mode", value: txn.transactionMode }],
        party: {
            label: isReceipt ? "Received From" : "Paid To",
            name,
            lines: [[customer.customerType, customer.customerCode].filter(Boolean).join(" · "), customer.address, customer.contact && `Phone: ${customer.contact}`],
        },
        details: {
            title: "Settlement",
            items: present([
                { label: isReceipt ? "Amount received" : "Amount paid", value: formatINR(amount) },
                { label: "Mode", value: txn.transactionMode },
                settled.length > 0 && { label: "Settled against", value: settled.join(", ") },
                advance > 0 && { label: isReceipt ? "Kept as advance" : "Paid in advance", value: formatINR(advance), tone: "warning" },
                entry && { label: "Previous balance", value: formatDrCr(entry.balanceBefore) },
                entry && { label: "Closing balance", value: formatDrCr(entry.balanceAfter), tone: "accent" },
            ]),
        },
        totals: grandTotal(isReceipt ? "Amount Received" : "Amount Paid", amount),
        amountInWords: amountInWords(amount),
        note: txn.remark ? { title: "Remark", text: txn.remark } : null,
        headline: `${isReceipt ? "Receipt from" : "Payment to"} ${name} · ${formatINR(amount)}`,
        subject: `${isReceipt ? "Receipt" : "Payment"} ${name} · ${formatINR(amount)} · ${formatDateIN(txn.date)}`,
    };
};

// ---------------------------------------------------------------------------------------------
// Salary payment (Payroll page)
// ---------------------------------------------------------------------------------------------

/** `payment` has `empId` populated. */
export const describeSalaryPayment = (payment) => {
    const emp = payment.empId || {};
    const net = round2(payment.netPayableAmount);
    const advanceBefore = round2(payment.advanceBalanceBefore || 0);
    const advanceTaken = round2(payment.advancedAmount || 0);
    const month = monthLabel(payment.paymentMonth);

    return {
        title: "SALARY VOUCHER",
        number: shortDocNo(payment._id),
        date: formatDateIN(payment.date),
        meta: [{ label: "Salary month", value: month }],
        party: {
            label: "Paid To",
            name: emp.name || "Employee",
            lines: [[emp.employeeCode, emp.employeeType].filter(Boolean).join(" · "), emp.contact && `Phone: ${emp.contact}`],
        },
        details: {
            title: "Salary Calculation",
            items: present([
                { label: "Salary month", value: month },
                { label: "Days worked", value: `${payment.totalPayableDays} (Full ${payment.fullDays ?? 0}, Half ${payment.halfDays ?? 0})` },
                { label: "Rate per day", value: formatINR(payment.perDay) },
                { label: "Gross salary", value: formatINR(payment.grossSalary) },
                advanceTaken > 0 && { label: "Advance recovered", value: `− ${formatINR(advanceTaken)}`, tone: "warning" },
                advanceBefore > 0 && { label: "Advance balance left", value: formatINR(Math.max(0, advanceBefore - advanceTaken)) },
                { label: "Paid by", value: net > 0 ? payment.paymentMode || "Cash" : "Adjusted against advance" },
            ]),
        },
        totals: grandTotal("Net Salary Paid", net),
        amountInWords: amountInWords(net),
        note: payment.remark ? { title: "Remark", text: payment.remark } : null,
        headline: `Salary of ${emp.name || "employee"} for ${month} · ${formatINR(net)}`,
        subject: `Salary ${emp.name || "Employee"} (${month}) · ${formatINR(net)} · ${formatDateIN(payment.date)}`,
    };
};

// ---------------------------------------------------------------------------------------------
// Employee advance (Employee page → Give / Receive Advance, or the opening advance at registration)
// ---------------------------------------------------------------------------------------------

/**
 * `advance` has `empId` populated, including the employee's current total advance (`advancedAmount`).
 * GIVEN: "₹X given, total advance ₹Y". RECEIVED: "received ₹X from NAME for advance recovery, pending ₹Y".
 */
export const describeAdvance = (advance) => {
    const emp = advance.empId || {};
    const amount = round2(advance.amount);
    const name = emp.name || "Employee";
    const received = advance.type === "RECEIVED";
    // What the employee owes now, this entry included
    const owed = emp.advancedAmount === undefined ? null : round2(emp.advancedAmount);
    const date = formatDateIN(advance.date);

    const party = {
        label: received ? "Received From" : "Paid To",
        name,
        lines: [[emp.employeeCode, emp.employeeType].filter(Boolean).join(" · "), emp.contact && `Phone: ${emp.contact}`],
    };

    if (received) {
        const pendingTone = owed > 0 ? "warning" : "success";
        const pendingSentence = owed === null ? "" : owed > 0 ? ` Pending advance: ${formatINR(owed)}.` : " Advance fully recovered.";
        const pendingInline = owed === null ? "" : ` (pending ${formatINR(owed)})`;
        return {
            title: "ADVANCE RECOVERY VOUCHER",
            number: shortDocNo(advance._id),
            date,
            meta: [{ label: "Mode", value: advance.paymentMode }],
            summary: `Received ${formatINR(amount)} from ${name} for advance recovery.${pendingSentence}`,
            party,
            details: {
                title: "Advance Recovery",
                items: present([
                    { label: "Amount received", value: formatINR(amount) },
                    owed !== null && { label: "Pending advance", value: formatINR(owed), tone: pendingTone },
                    { label: "Received by", value: advance.paymentMode },
                ]),
            },
            totals: {
                rows: owed === null ? [] : [{ label: "Pending advance", value: formatINR(owed), tone: pendingTone }],
                grand: { label: "Advance Received", value: formatINR(amount) },
            },
            amountInWords: amountInWords(amount),
            note: advance.remark ? { title: "Remark", text: advance.remark } : null,
            headline: `Received ${formatINR(amount)} from ${name} for advance recovery${pendingInline}`,
            subject: `Advance recovery ${name} · received ${formatINR(amount)}${pendingInline} · ${date}`,
        };
    }

    const totalInline = owed === null ? "" : ` (total ${formatINR(owed)})`;
    return {
        title: "ADVANCE VOUCHER",
        number: shortDocNo(advance._id),
        date,
        meta: [{ label: "Mode", value: advance.paymentMode }],
        summary: `${formatINR(amount)} given to ${name} as advance.${owed === null ? "" : ` Total advance: ${formatINR(owed)}.`}`,
        party,
        details: {
            title: "Advance Details",
            items: present([
                { label: "Advance given now", value: formatINR(amount) },
                owed !== null && { label: "Total advance", value: formatINR(owed), tone: "warning" },
                { label: "Paid by", value: advance.paymentMode },
            ]),
        },
        totals: {
            rows: owed === null ? [] : [{ label: "Total advance (all given)", value: formatINR(owed), tone: "warning" }],
            grand: { label: "Advance Given Now", value: formatINR(amount) },
        },
        amountInWords: amountInWords(amount),
        note: advance.remark ? { title: "Remark", text: advance.remark } : null,
        headline: `Advance to ${name} · ${formatINR(amount)}${totalInline}`,
        subject: `Advance ${name} · ${formatINR(amount)}${totalInline} · ${date}`,
    };
};

// ---------------------------------------------------------------------------------------------
// Expense (light bill, rent, petrol, ...)
// ---------------------------------------------------------------------------------------------

export const describeExpense = (expense) => {
    const total = round2(expense.totalAmount);
    const isGst = expense.billType === "GST";
    const who = expense.paidTo || expense.category;

    return {
        title: "EXPENSE VOUCHER",
        number: expense.expenseNo || shortDocNo(expense._id),
        date: formatDateIN(expense.date),
        meta: [{ label: "Payment", value: expense.paymentMode }],
        party: {
            label: "Paid To",
            name: expense.paidTo || "—",
            lines: [`Category: ${expense.category}`, expense.billNo && `Vendor bill: ${expense.billNo}`],
        },
        details: {
            title: "Payment Details",
            items: present([
                { label: "Category", value: expense.category },
                { label: "Paid by", value: expense.paymentMode },
                expense.billNo && { label: "Vendor bill no.", value: expense.billNo },
                { label: "Amount paid", value: formatINR(total), tone: "accent" },
            ]),
        },
        items: {
            columns: [
                { label: "#", width: "6%", align: "center" },
                { label: "Description", width: "44%" },
                { label: "Qty", width: "12%", align: "right" },
                { label: "Rate", width: "18%", align: "right" },
                { label: "Amount", width: "20%", align: "right" },
            ],
            rows: (expense.items || []).map((item, index) => [
                String(index + 1),
                { text: item.description, strong: true },
                String(item.quantity),
                formatINR(item.rate),
                { text: formatINR(item.total ?? round2(item.quantity * item.rate)), strong: true },
            ]),
        },
        totals: {
            rows: present(
                isGst
                    ? [
                          { label: "Subtotal", value: formatINR(expense.subTotal) },
                          expense.cgstAmount > 0 && { label: "CGST", value: formatINR(expense.cgstAmount) },
                          expense.sgstAmount > 0 && { label: "SGST", value: formatINR(expense.sgstAmount) },
                      ]
                    : []
            ),
            grand: { label: "Total Paid", value: formatINR(total) },
        },
        amountInWords: amountInWords(total),
        note: expense.remark ? { title: "Remark", text: expense.remark } : null,
        headline: `Expense · ${who} · ${formatINR(total)}`,
        subject: `Expense ${expense.expenseNo || ""} · ${who} · ${formatINR(total)} · ${formatDateIN(expense.date)}`,
    };
};

// ---------------------------------------------------------------------------------------------
// Scrap cleaning team payment
// ---------------------------------------------------------------------------------------------

/** `payment` has `teamId` populated. */
export const describeCleaningPayment = (payment) => {
    const team = payment.teamId || {};
    const amount = round2(payment.amount);

    return {
        title: "CLEANING PAYMENT VOUCHER",
        number: shortDocNo(payment._id),
        date: formatDateIN(payment.date),
        meta: [{ label: "Mode", value: payment.paymentMode }],
        party: {
            label: "Paid To (Cleaning Team)",
            name: team.name || "Cleaning team",
            lines: [payment.receivedByName && `Received by ${payment.receivedByName}`],
        },
        details: {
            title: "Payment Details",
            items: present([
                { label: "Amount paid", value: formatINR(amount), tone: "accent" },
                { label: "Paid by", value: payment.paymentMode },
                payment.receivedByName && { label: "Received by", value: payment.receivedByName },
            ]),
        },
        totals: grandTotal("Amount Paid", amount),
        amountInWords: amountInWords(amount),
        note: payment.remark ? { title: "Remark", text: payment.remark } : null,
        headline: `Cleaning payment to ${team.name || "team"} · ${formatINR(amount)}`,
        subject: `Cleaning payment ${team.name || "team"} · ${formatINR(amount)} · ${formatDateIN(payment.date)}`,
    };
};

// ---------------------------------------------------------------------------------------------
// Loading by id
// ---------------------------------------------------------------------------------------------

const CUSTOMER_FIELDS = "customerCode customerType farmerName companyName ownerName contact address";

/**
 * Re-reads a saved record and describes it. kind: "PARTY" | "SALARY" | "ADVANCE" | "EXPENSE" | "CLEANING".
 * Pass `{ deleted: true }` for a record that is about to be removed (its ledger balances are left out).
 * Returns null when the record does not exist.
 */
export const loadVoucher = async (kind, id, { deleted = false } = {}) => {
    switch (kind) {
        case "PARTY": {
            const txn = await Transaction.findById(id).populate("custId", CUSTOMER_FIELDS).lean();
            if (!txn) return null;
            const entry = !deleted && txn.ledgerEntryId ? await LedgerEntry.findById(txn.ledgerEntryId).lean() : null;
            return describePartyTransaction(txn, entry);
        }
        case "SALARY": {
            const payment = await Payment.findById(id).populate("empId", "employeeCode name contact employeeType").lean();
            return payment ? describeSalaryPayment(payment) : null;
        }
        case "ADVANCE": {
            const advance = await EmployeeAdvance.findById(id).populate("empId", "employeeCode name contact employeeType advancedAmount").lean();
            return advance ? describeAdvance(advance) : null;
        }
        case "EXPENSE": {
            const expense = await Expense.findById(id).lean();
            return expense ? describeExpense(expense) : null;
        }
        case "CLEANING": {
            const payment = await CleaningPayment.findById(id).populate("teamId", "name").lean();
            return payment ? describeCleaningPayment(payment) : null;
        }
        default:
            throw new Error(`Unknown voucher kind: ${kind}`);
    }
};
