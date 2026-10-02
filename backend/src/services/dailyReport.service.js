import Account from "../models/account.model.js";
import Attendance from "../models/attendance.model.js";
import Customer from "../models/customer.model.js";
import Expense from "../models/expense.model.js";
import "../models/product.model.js"; // registered for populate()
import Production from "../models/production.model.js";
import Purchase from "../models/purchase.model.js";
import ScrapCleaning from "../models/scrapCleaning.model.js";
import Sell from "../models/sell.model.js";
import Store from "../models/store.model.js";
import Transaction from "../models/transaction.model.js";
import { LOW_STOCK_THRESHOLD } from "../utils/constant.js";
import { istTodayString } from "../utils/date.js";
import { round2 } from "./ledger.service.js";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written YYYY-MM-DD. */
export const isValidIsoDate = (value) => ISO_DATE.test(value || "") && !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime());

const partyDisplayName = (party) => party?.companyName || party?.farmerName || party?.ownerName || "Party";

/**
 * Everything that happened on one calendar day (default: today in India), for the daily summary email.
 * Figures follow the dashboard's rules (see dashboard.service.js): bills come from their own documents,
 * cash flow from Transaction only. Document dates are stored at UTC midnight, so the day is matched in UTC.
 */
export const getDailyReportData = async (isoDate = istTodayString()) => {
    const start = new Date(`${isoDate}T00:00:00.000Z`);
    const end = new Date(`${isoDate}T23:59:59.999Z`);
    const today = { date: { $gte: start, $lte: end } };
    const partySelect = "farmerName companyName ownerName";

    const [sales, purchases, cash, expenses, production, scrap, attendance, lowStock, account, parties] = await Promise.all([
        Sell.find(today).populate("custId", partySelect).sort({ createdAt: 1 }).lean(),
        Purchase.find(today).populate("custId", partySelect).sort({ createdAt: 1 }).lean(),
        Transaction.aggregate([{ $match: today }, { $group: { _id: "$transactionType", total: { $sum: "$totalAmount" } } }]),
        Expense.aggregate([{ $match: today }, { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$totalAmount" } } }]),
        Production.aggregate([
            { $match: today },
            { $group: { _id: "$unit", quantity: { $sum: "$quantity" }, weight: { $sum: "$weight" }, entries: { $sum: 1 } } },
        ]),
        ScrapCleaning.aggregate([{ $match: today }, { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$totalAmount" } } }]),
        Attendance.aggregate([{ $match: { ...today, isDelete: false } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
        Store.find({ availableStock: { $lte: LOW_STOCK_THRESHOLD } }).populate("productId", "name").sort({ availableStock: 1 }).lean(),
        Account.findOne({}).lean(),
        Customer.aggregate([
            { $match: { isDelete: false } },
            { $group: { _id: null, receivable: { $sum: "$receivableAmount" }, payable: { $sum: "$payableAmount" } } },
        ]),
    ]);

    const billRow = (bill, partyKey) => ({
        billNo: bill.billNo || String(bill._id).slice(-8).toUpperCase(),
        [partyKey]: partyDisplayName(bill.custId),
        totalAmount: round2(bill.totalAmount),
        paidAmount: round2(bill.paidAmount),
    });
    const sum = (rows, key) => round2(rows.reduce((total, row) => total + row[key], 0));
    const saleRows = sales.map((s) => billRow(s, "customerName"));
    const purchaseRows = purchases.map((p) => billRow(p, "supplierName"));

    const cashOf = (type) => round2(cash.find((row) => row._id === type)?.total || 0);
    const cashIn = cashOf("Credit");
    const cashOut = cashOf("Debit");

    const productionOf = (unit) => production.find((row) => row._id === unit);
    const attendanceOf = (status) => attendance.find((row) => row._id === status)?.count || 0;

    return {
        dateString: isoDate,
        sales: {
            count: saleRows.length,
            total: sum(saleRows, "totalAmount"),
            paid: sum(saleRows, "paidAmount"),
            list: saleRows,
        },
        purchases: {
            count: purchaseRows.length,
            total: sum(purchaseRows, "totalAmount"),
            paid: sum(purchaseRows, "paidAmount"),
            list: purchaseRows,
        },
        cashFlow: { in: cashIn, out: cashOut, net: round2(cashIn - cashOut) },
        expenses: { count: expenses[0]?.count || 0, total: round2(expenses[0]?.total || 0) },
        production: {
            pieces: productionOf("QTY")?.quantity || 0,
            kilograms: Math.round((productionOf("WEIGHT")?.weight || 0) * 1000) / 1000,
            entries: production.reduce((total, row) => total + row.entries, 0),
        },
        scrap: { count: scrap[0]?.count || 0, total: round2(scrap[0]?.total || 0) },
        attendance: { present: attendanceOf("Full Day"), halfDay: attendanceOf("Half Day"), absent: attendanceOf("Absent") },
        lowStock: lowStock
            .filter((store) => store.productId)
            .map((store) => ({ name: store.productId.name, unit: store.unit, available: store.availableStock })),
        outstanding: { receivable: round2(parties[0]?.receivable || 0), payable: round2(parties[0]?.payable || 0) },
        bookBalance: round2(account?.balance || 0),
    };
};
