import Account from "../models/account.model.js";
import Attendance from "../models/attendance.model.js";
import CleaningPayment from "../models/cleaningPayment.model.js";
import Customer from "../models/customer.model.js";
import Employee from "../models/employee.model.js";
import Expense from "../models/expense.model.js";
import LedgerEntry from "../models/ledgerEntry.model.js";
import Payment from "../models/payment.model.js";
import Product from "../models/product.model.js";
import Production from "../models/production.model.js";
import Purchase from "../models/purchase.model.js";
import ScrapCleaning from "../models/scrapCleaning.model.js";
import Sell from "../models/sell.model.js";
import Store from "../models/store.model.js";
import Transaction from "../models/transaction.model.js";
import { LOW_STOCK_THRESHOLD } from "../utils/constant.js";
import { istMonthString, istTodayString } from "../utils/date.js";
import { HttpError } from "../utils/transaction.js";
import { round2 } from "./ledger.service.js";

/**
 * Read-only aggregations behind the dashboard. Everything here is computed from the same collections
 * the module pages use; nothing is estimated.
 *
 * Accounting rules the numbers follow:
 *  - Cash flow uses Transaction only. Sales / purchases / expenses use their own documents only.
 *    A Transaction duplicates the cash part of a bill, expense, cleaning payment or salary, so the
 *    two families are never added together.
 *  - Receivable / payable come from Customer balances (ledger-maintained), not Account.receivableAmount,
 *    which also holds staff advances.
 *  - Document dates are calendar dates stored at UTC midnight, so they are grouped in UTC. "Today" is
 *    the calendar date in India.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const toDay = (isoDate) => new Date(`${isoDate}T00:00:00.000Z`);
const toDayEnd = (isoDate) => new Date(`${isoDate}T23:59:59.999Z`);
const isoDay = (date) => date.toISOString().slice(0, 10);
const addDays = (isoDate, days) => isoDay(new Date(toDay(isoDate).getTime() + days * DAY_MS));

/** "₹1,250" for alert text (whole rupees; sign dropped, the wording carries the direction). */
const rupees = (amount) => `₹${Math.round(Math.abs(Number(amount) || 0)).toLocaleString("en-IN")}`;

const partyName = (customer) => customer?.farmerName || customer?.companyName || "";

/** Validates the requested range (default: this month so far) and derives the equal-length previous range. */
export const resolveRange = ({ startDate, endDate } = {}) => {
    const today = istTodayString();
    const start = startDate || `${today.slice(0, 7)}-01`;
    const end = endDate || today;

    for (const value of [start, end]) {
        if (!ISO_DATE.test(value) || isoDay(toDay(value)) !== value) {
            throw new HttpError(400, "INVALID_DATE", "Dates must be valid and in YYYY-MM-DD format.");
        }
    }
    if (start > end) {
        throw new HttpError(400, "INVALID_DATE_RANGE", "Start date must be before or equal to end date.");
    }

    const days = Math.round((toDay(end) - toDay(start)) / DAY_MS) + 1;
    if (days > MAX_RANGE_DAYS) {
        throw new HttpError(400, "RANGE_TOO_LARGE", `Choose a range of at most ${MAX_RANGE_DAYS} days.`);
    }

    const previousEnd = addDays(start, -1);
    const previousStart = addDays(previousEnd, -(days - 1));

    return {
        startDate: start,
        endDate: end,
        days,
        start: toDay(start),
        end: toDayEnd(end),
        previous: {
            startDate: previousStart,
            endDate: previousEnd,
            start: toDay(previousStart),
            end: toDayEnd(previousEnd),
        },
    };
};

const between = (range) => ({ date: { $gte: range.start, $lte: range.end } });

/** Count and sums for the documents matching `match`; `sums` maps output name → field. */
const totals = async (Model, match, sums = {}) => {
    const group = { _id: null, count: { $sum: 1 } };
    for (const [key, field] of Object.entries(sums)) group[key] = { $sum: `$${field}` };

    const [row] = await Model.aggregate([{ $match: match }, { $group: group }]);
    const result = { count: row?.count || 0 };
    for (const key of Object.keys(sums)) result[key] = round2(row?.[key] || 0);
    return result;
};

const cashFlow = async (range) => {
    const rows = await Transaction.aggregate([
        { $match: between(range) },
        { $group: { _id: "$transactionType", amount: { $sum: "$totalAmount" } } },
    ]);
    const amountOf = (type) => round2(rows.find((r) => r._id === type)?.amount || 0);
    const cashIn = amountOf("Credit");
    const cashOut = amountOf("Debit");
    return { in: cashIn, out: cashOut, net: round2(cashIn - cashOut) };
};

/** Positive team balances (work done minus payments) are money we owe the cleaning teams. */
const cleaningDues = async () => {
    const [work, paid] = await Promise.all([
        ScrapCleaning.aggregate([{ $group: { _id: "$teamId", amount: { $sum: "$totalAmount" } } }]),
        CleaningPayment.aggregate([{ $group: { _id: "$teamId", amount: { $sum: "$amount" } } }]),
    ]);

    const balances = new Map();
    for (const w of work) balances.set(String(w._id), w.amount);
    // A team paid ahead of its work ends up with a negative (advance) balance and is not owed anything
    for (const p of paid) balances.set(String(p._id), (balances.get(String(p._id)) || 0) - p.amount);

    let amount = 0;
    let teams = 0;
    for (const balance of balances.values()) {
        if (round2(balance) > 0) {
            amount += balance;
            teams += 1;
        }
    }
    return { amount: round2(amount), teams };
};

const partyTotals = async () => {
    const [row] = await Customer.aggregate([
        { $match: { isDelete: false } },
        {
            $group: {
                _id: null,
                parties: { $sum: 1 },
                receivable: { $sum: "$receivableAmount" },
                payable: { $sum: "$payableAmount" },
                debtors: { $sum: { $cond: [{ $gt: ["$receivableAmount", 0] }, 1, 0] } },
                creditors: { $sum: { $cond: [{ $gt: ["$payableAmount", 0] }, 1, 0] } },
            },
        },
    ]);
    return {
        parties: row?.parties || 0,
        receivable: round2(row?.receivable || 0),
        payable: round2(row?.payable || 0),
        debtors: row?.debtors || 0,
        creditors: row?.creditors || 0,
    };
};

const staffAdvances = async () => {
    const [row] = await Employee.aggregate([
        { $match: { isDelete: false } },
        { $group: { _id: null, amount: { $sum: "$advancedAmount" } } },
    ]);
    return round2(row?.amount || 0);
};

const topParties = async (side, limit = 5) => {
    const field = side === "receivable" ? "receivableAmount" : "payableAmount";
    const rows = await Customer.find({ isDelete: false, [field]: { $gt: 0 } })
        .sort({ [field]: -1 })
        .limit(limit)
        .select(`customerCode customerType farmerName companyName ${field}`)
        .lean();
    return rows.map((c) => ({
        id: c._id,
        code: c.customerCode,
        type: c.customerType,
        name: partyName(c),
        amount: round2(c[field]),
    }));
};

/**
 * Checks the stored company totals against what the records add up to. Until opening cash and staff
 * advances are recorded in the cash book the balance difference is expected to be non-zero, so it is
 * reported as a difference rather than hidden.
 */
export const getReconciliation = async () => {
    const [account, flows, parties, advances] = await Promise.all([
        Account.findOne({}).lean(),
        Transaction.aggregate([{ $group: { _id: "$transactionType", amount: { $sum: "$totalAmount" } } }]),
        partyTotals(),
        staffAdvances(),
    ]);

    const amountOf = (type) => flows.find((r) => r._id === type)?.amount || 0;
    const bookBalance = round2(account?.balance || 0);
    const cashBookNet = round2(amountOf("Credit") - amountOf("Debit"));
    const expectedReceivable = round2(parties.receivable + advances);

    return {
        bookBalance,
        cashBookNet,
        balanceDifference: round2(bookBalance - cashBookNet),
        accountReceivable: round2(account?.receivableAmount || 0),
        expectedReceivable,
        receivableDifference: round2((account?.receivableAmount || 0) - expectedReceivable),
        accountPayable: round2(account?.payableAmount || 0),
        expectedPayable: parties.payable,
        payableDifference: round2((account?.payableAmount || 0) - parties.payable),
    };
};

export const getSummary = async (range) => {
    const current = between(range);
    const previous = between(range.previous);

    const [
        salesNow,
        salesBefore,
        purchasesNow,
        purchasesBefore,
        expensesNow,
        expensesBefore,
        payrollNow,
        payrollBefore,
        flowNow,
        flowBefore,
        production,
        parties,
        advances,
        cleaning,
        reconciliation,
        topDebtors,
        topCreditors,
    ] = await Promise.all([
        totals(Sell, current, { amount: "totalAmount" }),
        totals(Sell, previous, { amount: "totalAmount" }),
        totals(Purchase, current, { amount: "totalAmount" }),
        totals(Purchase, previous, { amount: "totalAmount" }),
        totals(Expense, current, { amount: "totalAmount", cgst: "cgstAmount", sgst: "sgstAmount" }),
        totals(Expense, previous, { amount: "totalAmount" }),
        totals(Payment, current, { gross: "grossSalary", net: "netPayableAmount", advanceRecovered: "advancedAmount" }),
        totals(Payment, previous, { net: "netPayableAmount" }),
        cashFlow(range),
        cashFlow(range.previous),
        Production.aggregate([
            { $match: current },
            {
                $group: {
                    _id: "$unit",
                    quantity: { $sum: "$quantity" },
                    weight: { $sum: "$weight" },
                    entries: { $sum: 1 },
                },
            },
        ]),
        partyTotals(),
        staffAdvances(),
        cleaningDues(),
        getReconciliation(),
        topParties("receivable"),
        topParties("payable"),
    ]);

    const pieces = production.find((p) => p._id === "QTY");
    const kilograms = production.find((p) => p._id === "WEIGHT");

    return {
        range: { startDate: range.startDate, endDate: range.endDate, days: range.days },
        previousRange: { startDate: range.previous.startDate, endDate: range.previous.endDate },
        scope: { canViewFinancials: true },
        cash: {
            bookBalance: reconciliation.bookBalance,
            reconciliation,
        },
        receivable: {
            total: parties.receivable,
            parties: parties.debtors,
            staffAdvances: advances,
        },
        payable: {
            total: parties.payable,
            parties: parties.creditors,
            cleaningTeams: cleaning,
        },
        cashFlow: {
            in: flowNow.in,
            out: flowNow.out,
            net: flowNow.net,
            previousIn: flowBefore.in,
            previousOut: flowBefore.out,
        },
        sales: { amount: salesNow.amount, count: salesNow.count, previousAmount: salesBefore.amount },
        purchases: { amount: purchasesNow.amount, count: purchasesNow.count, previousAmount: purchasesBefore.amount },
        expenses: {
            amount: expensesNow.amount,
            gst: round2(expensesNow.cgst + expensesNow.sgst),
            count: expensesNow.count,
            previousAmount: expensesBefore.amount,
        },
        payroll: {
            gross: payrollNow.gross,
            net: payrollNow.net,
            advanceRecovered: payrollNow.advanceRecovered,
            count: payrollNow.count,
            previousNet: payrollBefore.net,
        },
        production: {
            pieces: pieces?.quantity || 0,
            kilograms: Math.round((kilograms?.weight || 0) * 1000) / 1000,
            entries: production.reduce((n, p) => n + p.entries, 0),
        },
        topDebtors,
        topCreditors,
    };
};

/** Bucket key (day / week starting Monday / month) for a YYYY-MM-DD date. */
const bucketKey = (granularity, day) => {
    if (granularity === "day") return day;
    if (granularity === "month") return day.slice(0, 7);
    const date = toDay(day);
    const sinceMonday = (date.getUTCDay() + 6) % 7;
    return addDays(day, -sinceMonday);
};

export const getTrends = async (range) => {
    const granularity = range.days <= 31 ? "day" : range.days <= 120 ? "week" : "month";
    const match = between(range);
    const day = { $dateToString: { format: "%Y-%m-%d", date: "$date", timezone: "UTC" } };
    const dailySum = (Model, field) =>
        Model.aggregate([{ $match: match }, { $group: { _id: day, amount: { $sum: `$${field}` } } }]);

    const [sales, purchases, flows, categories, production] = await Promise.all([
        dailySum(Sell, "totalAmount"),
        dailySum(Purchase, "totalAmount"),
        Transaction.aggregate([
            { $match: match },
            { $group: { _id: { day, type: "$transactionType" }, amount: { $sum: "$totalAmount" } } },
        ]),
        Expense.aggregate([
            { $match: match },
            { $group: { _id: "$category", amount: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
            { $sort: { amount: -1 } },
        ]),
        Production.aggregate([
            { $match: match },
            {
                $group: {
                    _id: { productId: "$productId", shift: "$shift" },
                    unit: { $first: "$unit" },
                    value: { $sum: { $cond: [{ $eq: ["$unit", "QTY"] }, "$quantity", "$weight"] } },
                },
            },
        ]),
    ]);

    // Every bucket in the range gets a row, so empty periods show as zero instead of disappearing
    const buckets = new Map();
    for (let i = 0; i < range.days; i += 1) {
        const key = bucketKey(granularity, addDays(range.startDate, i));
        if (!buckets.has(key)) buckets.set(key, { key, sales: 0, purchases: 0, cashIn: 0, cashOut: 0 });
    }
    const add = (dayString, field, amount) => {
        const bucket = buckets.get(bucketKey(granularity, dayString));
        if (bucket) bucket[field] += amount;
    };
    for (const row of sales) add(row._id, "sales", row.amount);
    for (const row of purchases) add(row._id, "purchases", row.amount);
    for (const row of flows) add(row._id.day, row._id.type === "Credit" ? "cashIn" : "cashOut", row.amount);

    const series = [...buckets.values()].map((b) => ({
        key: b.key,
        sales: round2(b.sales),
        purchases: round2(b.purchases),
        cashIn: round2(b.cashIn),
        cashOut: round2(b.cashOut),
    }));

    const products = await Product.find({ _id: { $in: production.map((p) => p._id.productId) } })
        .select("name")
        .lean();
    const nameById = new Map(products.map((p) => [String(p._id), p.name]));
    const byProduct = new Map();
    for (const row of production) {
        const id = String(row._id.productId);
        if (!byProduct.has(id)) {
            byProduct.set(id, { productId: id, name: nameById.get(id) || "Unknown product", unit: row.unit, day: 0, night: 0, total: 0 });
        }
        const entry = byProduct.get(id);
        const value = Math.round(row.value * 1000) / 1000;
        if (row._id.shift === "NIGHT") entry.night += value;
        else entry.day += value;
        entry.total += value;
    }

    return {
        granularity,
        series,
        expensesByCategory: categories.map((c) => ({ category: c._id, amount: round2(c.amount), count: c.count })),
        productionByProduct: [...byProduct.values()].sort((a, b) => b.total - a.total),
    };
};

const AGE_BUCKETS = ["0-30 days", "31-60 days", "61-90 days", "90+ days"];

/**
 * Open ledger amounts by age of the bill. There are no due dates in the system, so this is age since
 * the bill date, not "overdue".
 */
export const getAgeing = async () => {
    const asOf = istTodayString();
    const todayDate = toDay(asOf);

    const side = (sign) =>
        LedgerEntry.aggregate([
            { $match: { outstanding: sign > 0 ? { $gt: 0 } : { $lt: 0 } } },
            {
                $project: {
                    amount: sign > 0 ? "$outstanding" : { $multiply: ["$outstanding", -1] },
                    age: { $floor: { $divide: [{ $subtract: [todayDate, "$date"] }, DAY_MS] } },
                },
            },
            {
                $group: {
                    _id: {
                        $switch: {
                            branches: [
                                { case: { $lte: ["$age", 30] }, then: 0 },
                                { case: { $lte: ["$age", 60] }, then: 1 },
                                { case: { $lte: ["$age", 90] }, then: 2 },
                            ],
                            default: 3,
                        },
                    },
                    amount: { $sum: "$amount" },
                    count: { $sum: 1 },
                },
            },
        ]);

    const shape = (rows) => {
        const buckets = AGE_BUCKETS.map((label, index) => {
            const row = rows.find((r) => r._id === index);
            return { label, amount: round2(row?.amount || 0), count: row?.count || 0 };
        });
        return { buckets, total: round2(buckets.reduce((sum, b) => sum + b.amount, 0)) };
    };

    const [receivable, payable] = await Promise.all([side(1), side(-1)]);
    return { asOf, receivable: shape(receivable), payable: shape(payable) };
};

export const getInventory = async () => {
    const stores = await Store.find()
        .populate({ path: "productId", select: "name unit isDelete", match: { isDelete: false } })
        .lean();

    const items = stores
        .filter((s) => s.productId)
        .map((s) => {
            const stock = Number(s.availableStock || 0);
            return {
                productId: s.productId._id,
                name: s.productId.name,
                unit: s.unit,
                availableStock: Math.round(stock * 1000) / 1000,
                status: stock <= 0 ? "OUT" : stock <= LOW_STOCK_THRESHOLD ? "LOW" : "OK",
            };
        })
        .sort((a, b) => a.availableStock - b.availableStock);

    return {
        lowStockThreshold: LOW_STOCK_THRESHOLD,
        totalItems: items.length,
        outOfStock: items.filter((i) => i.status === "OUT").length,
        lowStock: items.filter((i) => i.status === "LOW").length,
        items,
    };
};

const previousMonthString = () => {
    const [year, month] = istMonthString().split("-").map(Number);
    return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
};

const monthRange = (monthString) => {
    const [year, month] = monthString.split("-").map(Number);
    return {
        $gte: new Date(Date.UTC(year, month - 1, 1)),
        $lte: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
    };
};

const monthLabel = (monthString) => {
    const [year, month] = monthString.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
};

const SEVERITY_ORDER = { danger: 0, warning: 1, info: 2 };

/** What needs attention now. Every item links to the page where it is resolved. */
export const getAlerts = async () => {
    const today = istTodayString();
    const todayDate = toDay(today);
    const isSunday = todayDate.getUTCDay() === 0;
    const payrollMonth = previousMonthString();

    const [inventory, ageing, reconciliation, cleaning, paidIds, attendedIds, workers, markedToday] = await Promise.all([
        getInventory(),
        getAgeing(),
        getReconciliation(),
        cleaningDues(),
        Payment.distinct("empId", { paymentMonth: payrollMonth }),
        Attendance.distinct("empId", { isDelete: false, date: monthRange(payrollMonth) }),
        Employee.find({ isActive: true, isDelete: false, employeeType: "Worker" }).select("_id").lean(),
        Attendance.distinct("empId", { isDelete: false, date: todayDate }),
    ]);

    const alerts = [];
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    const names = (items) => {
        const shown = items.slice(0, 3).map((i) => i.name).join(", ");
        return items.length > 3 ? `${shown} and ${items.length - 3} more` : shown;
    };

    const out = inventory.items.filter((i) => i.status === "OUT");
    if (out.length > 0) {
        alerts.push({
            id: "out-of-stock",
            severity: "danger",
            title: `${plural(out.length, "product")} out of stock`,
            detail: names(out),
            count: out.length,
            href: "/inventory/stock-ledger",
        });
    }

    const low = inventory.items.filter((i) => i.status === "LOW");
    if (low.length > 0) {
        alerts.push({
            id: "low-stock",
            severity: "warning",
            title: `${plural(low.length, "product")} running low`,
            detail: `${names(low)} (at or below ${inventory.lowStockThreshold})`,
            count: low.length,
            href: "/inventory/stock-ledger",
        });
    }

    if (reconciliation.bookBalance < 0) {
        alerts.push({
            id: "negative-cash",
            severity: "danger",
            title: "Cash balance is negative",
            detail: "Payments exceed the recorded cash. Check for a missing opening balance or receipt.",
            amount: reconciliation.bookBalance,
            href: "/accounts/transactions",
        });
    }

    const older = ageing.receivable.buckets.slice(1);
    const olderAmount = round2(older.reduce((sum, b) => sum + b.amount, 0));
    const olderCount = older.reduce((sum, b) => sum + b.count, 0);
    if (olderAmount > 0) {
        alerts.push({
            id: "old-receivables",
            severity: "warning",
            title: `${plural(olderCount, "bill")} unpaid for over 30 days`,
            detail: "Counted from the bill date.",
            count: olderCount,
            amount: olderAmount,
            href: "/accounts/receivable",
        });
    }

    const attended = new Set(attendedIds.map(String));
    const paid = new Set(paidIds.map(String));
    const unpaidIds = [...attended].filter((id) => !paid.has(id));
    const pendingSalary =
        unpaidIds.length === 0
            ? 0
            : await Employee.countDocuments({
                  _id: { $in: unpaidIds },
                  isActive: true,
                  isDelete: false,
                  employeeType: { $ne: "Cleaner" },
              });
    if (pendingSalary > 0) {
        alerts.push({
            id: "pending-salary",
            severity: "warning",
            title: `Salary pending for ${plural(pendingSalary, "employee")}`,
            detail: `For ${monthLabel(payrollMonth)}.`,
            count: pendingSalary,
            href: "/payroll",
        });
    }

    if (!isSunday && workers.length > 0) {
        const marked = new Set(markedToday.map(String));
        const unmarked = workers.filter((w) => !marked.has(String(w._id))).length;
        if (unmarked > 0) {
            alerts.push({
                id: "attendance-unmarked",
                severity: "info",
                title: `No attendance recorded today for ${plural(unmarked, "worker")}`,
                detail: "Absent and unmarked are stored the same way.",
                count: unmarked,
                href: "/attendance",
            });
        }
    }

    if (cleaning.amount > 0) {
        alerts.push({
            id: "cleaning-dues",
            severity: "info",
            title: `${plural(cleaning.teams, "cleaning team")} to be paid`,
            detail: "Work done is more than payments made.",
            count: cleaning.teams,
            amount: cleaning.amount,
            href: "/scrap-cleaning",
        });
    }

    const receivableGap = reconciliation.receivableDifference;
    const payableGap = reconciliation.payableDifference;
    if (Math.abs(receivableGap) > 0.01 || Math.abs(payableGap) > 0.01) {
        const parts = [];
        if (Math.abs(receivableGap) > 0.01) {
            parts.push(`Account receivable is ${rupees(receivableGap)} ${receivableGap > 0 ? "more" : "less"} than party balances plus staff advances`);
        }
        if (Math.abs(payableGap) > 0.01) {
            parts.push(`account payable is ${rupees(payableGap)} ${payableGap > 0 ? "more" : "less"} than party balances`);
        }
        const detail = parts.join("; ");
        alerts.push({
            id: "totals-mismatch",
            severity: "warning",
            title: "Account totals don't match party balances",
            detail: `${detail.charAt(0).toUpperCase()}${detail.slice(1)}.`,
            href: "/accounts/overview",
        });
    }

    if (Math.abs(reconciliation.balanceDifference) > 0.01) {
        alerts.push({
            id: "cash-book-difference",
            severity: "info",
            title: "Cash balance differs from the cash book",
            detail: `The balance is ${rupees(reconciliation.balanceDifference)} ${reconciliation.balanceDifference > 0 ? "higher" : "lower"} than the cash-book total. Opening cash and staff advances are not entered in the cash book.`,
            href: "/accounts/transactions",
        });
    }

    alerts.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    return { alerts };
};

const PAYROLL_TREND_MONTHS = 6;
const WORKFORCE_LIST_LIMIT = 5;

/** The last `count` months (YYYY-MM) ending with the current month in India, oldest first. */
const lastMonths = (count) => {
    const [year, month] = istMonthString().split("-").map(Number);
    return Array.from({ length: count }, (_, i) => {
        const date = new Date(Date.UTC(year, month - 1 - (count - 1 - i), 1));
        return date.toISOString().slice(0, 7);
    });
};

/** Payable days and salary that attendance counts earn at a day rate (full day = 1, half day = 0.5). */
const earned = (counts = { full: 0, half: 0 }, perDay = 0) => {
    const days = counts.full + counts.half * 0.5;
    return { days, gross: round2(days * (Number(perDay) || 0)) };
};

const percent = (full, half, expected) => (expected > 0 ? Math.round(((full + half * 0.5) / expected) * 1000) / 10 : null);

/**
 * Staff, attendance and salary in one read.
 *
 * Rules the numbers follow (same as the Attendance and Payroll pages):
 *  - Attendance is kept for workers. "Absent" and "Unmark" are the same thing: no attendance record.
 *  - A day counts towards attendance only if it is not a Sunday and at least one record exists for it
 *    (today always counts), so holidays and days nobody entered are not shown as everyone absent.
 *  - Each day's roster is the active workers who existed on that day or have a record for it.
 *  - Salary is per day (full day 1, half day 0.5) at the employee's day rate, less the standing advance.
 *    Cleaners are paid as a team from Scrap Cleaning, not through payroll.
 */
export const getWorkforce = async (range) => {
    const today = istTodayString();
    const todayDate = toDay(today);
    const currentMonth = istMonthString();
    const previousMonth = previousMonthString();
    const trendMonths = lastMonths(PAYROLL_TREND_MONTHS);
    const granularity = range.days <= 31 ? "day" : range.days <= 120 ? "week" : "month";
    const day = { $dateToString: { format: "%Y-%m-%d", date: "$date", timezone: "UTC" } };

    const employees = await Employee.find({ isDelete: false })
        .select("name employeeCode employeeType perDay advancedAmount isActive createdAt")
        .lean();
    const active = employees.filter((e) => e.isActive);
    const workers = active.filter((e) => e.employeeType === "Worker");
    const workerIds = workers.map((w) => w._id);
    const payable = active.filter((e) => e.employeeType !== "Cleaner");

    const [rangeRows, todayRows, monthRows, payments, paidPrevious, paidCurrent] = await Promise.all([
        Attendance.aggregate([
            { $match: { isDelete: false, empId: { $in: workerIds }, date: { $gte: range.start, $lte: range.end } } },
            { $group: { _id: { day, empId: "$empId", status: "$status" } } },
        ]),
        Attendance.find({ isDelete: false, empId: { $in: workerIds }, date: todayDate }).select("empId status").lean(),
        Attendance.aggregate([
            {
                $match: {
                    isDelete: false,
                    date: { $gte: monthRange(previousMonth).$gte, $lte: monthRange(currentMonth).$lte },
                },
            },
            {
                $group: {
                    _id: {
                        empId: "$empId",
                        month: { $dateToString: { format: "%Y-%m", date: "$date", timezone: "UTC" } },
                        status: "$status",
                    },
                    count: { $sum: 1 },
                },
            },
        ]),
        Payment.aggregate([
            { $match: { paymentMonth: { $in: trendMonths } } },
            {
                $group: {
                    _id: "$paymentMonth",
                    gross: { $sum: "$grossSalary" },
                    net: { $sum: "$netPayableAmount" },
                    advance: { $sum: "$advancedAmount" },
                    employees: { $sum: 1 },
                },
            },
        ]),
        Payment.distinct("empId", { paymentMonth: previousMonth }),
        Payment.distinct("empId", { paymentMonth: currentMonth }),
    ]);

    // Attendance counts per day
    const perDay = new Map();
    for (const row of rangeRows) {
        const entry = perDay.get(row._id.day) || { full: 0, half: 0, ids: new Set() };
        if (row._id.status === "Full Day") entry.full += 1;
        else if (row._id.status === "Half Day") entry.half += 1;
        entry.ids.add(String(row._id.empId));
        perDay.set(row._id.day, entry);
    }

    // Buckets (day / week / month) over the range; only working days add to them
    const buckets = new Map();
    const series = [];
    for (let i = 0; i < range.days; i += 1) {
        const key = bucketKey(granularity, addDays(range.startDate, i));
        if (!buckets.has(key)) {
            const bucket = { key, fullDay: 0, halfDay: 0, absent: 0, workingDays: 0, expected: 0 };
            buckets.set(key, bucket);
            series.push(bucket);
        }
    }
    let workingDays = 0;
    for (let i = 0; i < range.days; i += 1) {
        const date = addDays(range.startDate, i);
        if (date > today) break;
        const counts = perDay.get(date);
        const isSunday = toDay(date).getUTCDay() === 0;
        if (isSunday || (!counts && date !== today)) continue;

        const dayEnd = toDayEnd(date).getTime();
        // Workers who existed that day, plus anyone with a record that day (entries can be back-dated)
        const roster = workers.filter((w) => new Date(w.createdAt).getTime() <= dayEnd || counts?.ids.has(String(w._id))).length;
        const full = counts?.full || 0;
        const half = counts?.half || 0;
        const bucket = buckets.get(bucketKey(granularity, date));
        bucket.fullDay += full;
        bucket.halfDay += half;
        bucket.absent += Math.max(0, roster - full - half);
        bucket.expected += roster;
        bucket.workingDays += 1;
        workingDays += 1;
    }
    const totals = series.reduce(
        (sum, b) => ({ full: sum.full + b.fullDay, half: sum.half + b.halfDay, absent: sum.absent + b.absent, expected: sum.expected + b.expected }),
        { full: 0, half: 0, absent: 0, expected: 0 }
    );
    for (const b of series) b.rate = percent(b.fullDay, b.halfDay, b.expected);

    // Today
    const marked = new Set(todayRows.map((r) => String(r.empId)));
    const todayFull = todayRows.filter((r) => r.status === "Full Day").length;
    const todayHalf = todayRows.filter((r) => r.status === "Half Day").length;
    const notMarked = workers.filter((w) => !marked.has(String(w._id)));

    // Earned days per employee for last and this month
    const attendanceBy = new Map();
    for (const row of monthRows) {
        const id = String(row._id.empId);
        const entry = attendanceBy.get(id) || {};
        entry[row._id.month] ||= { full: 0, half: 0 };
        if (row._id.status === "Full Day") entry[row._id.month].full += row.count;
        else if (row._id.status === "Half Day") entry[row._id.month].half += row.count;
        attendanceBy.set(id, entry);
    }
    const paidPreviousSet = new Set(paidPrevious.map(String));
    const paidCurrentSet = new Set(paidCurrent.map(String));

    const pendingList = [];
    for (const emp of payable) {
        const id = String(emp._id);
        const counts = attendanceBy.get(id)?.[previousMonth];
        if (!counts || paidPreviousSet.has(id)) continue;
        const { days, gross } = earned(counts, emp.perDay);
        const net = round2(Math.max(0, gross - Math.min(Number(emp.advancedAmount) || 0, gross)));
        pendingList.push({ id, name: emp.name, code: emp.employeeCode, days, gross, net });
    }
    pendingList.sort((a, b) => b.net - a.net);

    let accruedAmount = 0;
    let accruedEmployees = 0;
    for (const emp of payable) {
        const id = String(emp._id);
        const counts = attendanceBy.get(id)?.[currentMonth];
        if (!counts || paidCurrentSet.has(id)) continue;
        const { gross } = earned(counts, emp.perDay);
        if (gross > 0) {
            accruedAmount += gross;
            accruedEmployees += 1;
        }
    }

    const withAdvance = employees.filter((e) => (Number(e.advancedAmount) || 0) > 0).sort((a, b) => b.advancedAmount - a.advancedAmount);
    const paymentBy = new Map(payments.map((p) => [p._id, p]));

    return {
        asOf: today,
        headcount: {
            active: active.length,
            workers: workers.length,
            cleaners: active.length - payable.length,
            inactive: employees.length - active.length,
        },
        today: {
            date: today,
            isWeeklyOff: todayDate.getUTCDay() === 0,
            roster: workers.length,
            fullDay: todayFull,
            halfDay: todayHalf,
            notMarked: notMarked.length,
            rate: percent(todayFull, todayHalf, workers.length),
            notMarkedList: notMarked.slice(0, WORKFORCE_LIST_LIMIT).map((w) => ({ id: String(w._id), name: w.name, code: w.employeeCode })),
        },
        attendance: {
            granularity,
            workingDays,
            fullDay: totals.full,
            halfDay: totals.half,
            absent: totals.absent,
            rate: percent(totals.full, totals.half, totals.expected),
            series,
        },
        payroll: {
            trend: trendMonths.map((month) => {
                const row = paymentBy.get(month);
                return {
                    month,
                    gross: round2(row?.gross || 0),
                    net: round2(row?.net || 0),
                    advanceRecovered: round2(row?.advance || 0),
                    employees: row?.employees || 0,
                };
            }),
            pending: {
                month: previousMonth,
                label: monthLabel(previousMonth),
                employees: pendingList.length,
                amount: round2(pendingList.reduce((sum, e) => sum + e.net, 0)),
                top: pendingList.slice(0, WORKFORCE_LIST_LIMIT),
            },
            accrued: { month: currentMonth, label: monthLabel(currentMonth), employees: accruedEmployees, amount: round2(accruedAmount) },
            advances: {
                employees: withAdvance.length,
                amount: round2(withAdvance.reduce((sum, e) => sum + e.advancedAmount, 0)),
                top: withAdvance
                    .slice(0, WORKFORCE_LIST_LIMIT)
                    .map((e) => ({ id: String(e._id), name: e.name, code: e.employeeCode, amount: round2(e.advancedAmount) })),
            },
        },
    };
};

/** Latest records created across sales, purchases, receipts / payments and expenses. */
export const getActivity = async (limit = 10) => {
    const latest = (query) => query.sort({ createdAt: -1 }).limit(limit).lean();
    const party = { path: "custId", select: "farmerName companyName" };
    const author = { path: "createdBy", select: "name" };

    const [sales, purchases, transactions, expenses] = await Promise.all([
        latest(Sell.find().select("billNo date totalAmount createdAt custId createdBy").populate(party).populate(author)),
        latest(Purchase.find().select("billNo date totalAmount createdAt custId createdBy").populate(party).populate(author)),
        // Receipts and payments recorded against a party (bill cash, salary, expenses and cleaning have their own entries)
        latest(
            Transaction.find({ custId: { $ne: null }, "source.docType": null })
                .select("date totalAmount transactionType createdAt custId createdBy")
                .populate(party)
                .populate(author)
        ),
        latest(Expense.find().select("expenseNo date category paidTo totalAmount createdAt createdBy").populate(author)),
    ]);

    const items = [
        ...sales.map((s) => ({
            id: s._id,
            kind: "sale",
            title: s.billNo || "Sale",
            party: partyName(s.custId),
            amount: round2(s.totalAmount),
            date: s.date,
            createdAt: s.createdAt,
            createdBy: s.createdBy?.name || "",
            href: "/sales/invoices",
        })),
        ...purchases.map((p) => ({
            id: p._id,
            kind: "purchase",
            title: p.billNo || "Purchase",
            party: partyName(p.custId),
            amount: round2(p.totalAmount),
            date: p.date,
            createdAt: p.createdAt,
            createdBy: p.createdBy?.name || "",
            href: "/purchases/bills",
        })),
        ...transactions.map((t) => ({
            id: t._id,
            kind: t.transactionType === "Credit" ? "receipt" : "payment",
            title: t.transactionType === "Credit" ? "Receipt" : "Payment",
            party: partyName(t.custId),
            amount: round2(t.totalAmount),
            date: t.date,
            createdAt: t.createdAt,
            createdBy: t.createdBy?.name || "",
            href: "/accounts/transactions",
        })),
        ...expenses.map((e) => ({
            id: e._id,
            kind: "expense",
            title: e.expenseNo || "Expense",
            party: e.paidTo || e.category,
            amount: round2(e.totalAmount),
            date: e.date,
            createdAt: e.createdAt,
            createdBy: e.createdBy?.name || "",
            href: "/expense",
        })),
    ];

    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return { items: items.slice(0, limit) };
};
