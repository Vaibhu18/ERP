import assert from "node:assert/strict";
import { describe, it } from "node:test";
import nodemailer from "nodemailer";
import BRAND from "../src/config/brand.js";
import { isValidIsoDate } from "../src/services/dailyReport.service.js";
import { customerRegisterSchema } from "../src/validations/customer.schema.js";
import { buildDailySummaryEmail } from "../src/services/emailTemplates/dailySummaryTemplate.js";
import { LOGO_CID, logoAttachments } from "../src/services/emailTemplates/emailShell.js";
import { amountInWords, esc, formatDrCr } from "../src/services/emailTemplates/emailTokens.js";
import { buildPurchaseBillEmail } from "../src/services/emailTemplates/purchaseBillTemplate.js";
import { buildSaleBillEmail } from "../src/services/emailTemplates/saleBillTemplate.js";

const party = { customerType: "Party", customerCode: "SECUS001", companyName: "Party One", address: "Baramati", contact: "9876543212", gstin: "29AAAGM0289C1ZG" };
const paid = { status: "PAID", paidNow: 2000, adjusted: 0, settledLater: 0, due: 0, advance: 0, balanceBefore: 5580, balanceAfter: 5580 };

const sale = {
    _id: "b1",
    billNo: "SESB003",
    date: "2026-10-02T00:00:00.000Z",
    transactionMode: "Cash",
    custId: party,
    totalAmount: 2000,
    products: [{ productId: { name: "prd 2" }, unit: "WEIGHT", weight: 20, rate: 100, total: 2000 }],
    payment: paid,
};

describe("bill emails", () => {
    it("prints a sale bill the way the PDF does", () => {
        const html = buildSaleBillEmail(sale);
        for (const text of ["SALE INVOICE", "SESB003", "02 Oct 2026", "Bill To", "20.00 Kg", "₹2,000.00", "₹5,580.00 Dr", "Rupees Two Thousand Only", "Thank you for your business"]) {
            assert.ok(html.includes(text), `missing: ${text}`);
        }
    });

    it("takes the client name from the environment config, not from the template", () => {
        const html = buildSaleBillEmail(sale);
        assert.ok(html.includes(BRAND.companyName));
        assert.ok(html.includes(`For ${BRAND.companyName}`));
    });

    it("shows GST columns only on a GST purchase", () => {
        const base = { _id: "a1", billNo: "SEPB002", date: "2026-09-25T00:00:00.000Z", custId: party, totalAmount: 590, payment: { ...paid, paidNow: 0, due: 590, status: "UNPAID" } };
        const line = { productName: "test 2", amount: 1, rate: 500, subTotal: 500, cgst: 9, sgst: 9, total: 590 };
        const gst = buildPurchaseBillEmail({ ...base, billType: "GST", products: [line] });
        const normal = buildPurchaseBillEmail({ ...base, billType: "Normal", products: [line] });
        assert.ok(gst.includes("PURCHASE TAX INVOICE") && gst.includes("CGST") && gst.includes("@ 9%"));
        assert.ok(normal.includes("PURCHASE BILL") && !normal.includes("CGST"));
        assert.ok(gst.includes("UNPAID"));
    });

    it("marks an edited bill as updated", () => {
        assert.ok(buildSaleBillEmail(sale, { updated: true }).includes("Sale bill updated"));
        assert.ok(buildSaleBillEmail(sale).includes("New sale bill recorded"));
    });

    it("words the client's copy for the client, not the owner", () => {
        const html = buildSaleBillEmail(sale, { audience: "client" });
        assert.ok(html.includes("Your invoice"));
        assert.ok(!html.includes("New sale bill recorded"));
        assert.ok(html.includes("SALE INVOICE") && html.includes("SESB003"));
        assert.ok(buildPurchaseBillEmail({ ...sale, products: [{ productName: "x", amount: 1, rate: 1, total: 1 }] }, { audience: "client", updated: true }).includes("Updated purchase bill"));
    });

    it("escapes user-entered text", () => {
        const html = buildSaleBillEmail({ ...sale, remark: "<script>alert(1)</script>", custId: { ...party, companyName: "A & B <b>" } });
        assert.ok(!html.includes("<script>alert(1)</script>"));
        assert.ok(html.includes("A &amp; B &lt;b&gt;"));
    });

    it("builds a deliverable message with the logo inline", async () => {
        const html = buildSaleBillEmail(sale);
        assert.ok(html.includes(`cid:${LOGO_CID}`));
        const { message } = await nodemailer.createTransport({ jsonTransport: true }).sendMail({
            from: "a@example.com",
            to: "b@example.com",
            subject: "x",
            html,
            attachments: logoAttachments(),
        });
        assert.equal(JSON.parse(message).attachments[0].cid, LOGO_CID);
    });
});

describe("daily summary email", () => {
    const report = {
        dateString: "2026-10-02",
        sales: { count: 1, total: 2000, paid: 2000, list: [{ billNo: "SESB003", customerName: "Party One", totalAmount: 2000, paidAmount: 2000 }] },
        purchases: { count: 0, total: 0, paid: 0, list: [] },
        cashFlow: { in: 2000, out: 500, net: 1500 },
        expenses: { count: 1, total: 500 },
        production: { pieces: 40, kilograms: 120.5, entries: 2 },
        scrap: { count: 0, total: 0 },
        attendance: { present: 3, halfDay: 0, absent: 1 },
        lowStock: [{ name: "prd 2", unit: "WEIGHT", available: 4 }],
        outstanding: { receivable: 100, payable: 50 },
        bookBalance: 1000,
    };

    it("covers the day's operations", () => {
        const html = buildDailySummaryEmail(report);
        for (const text of ["DAILY SUMMARY", "02 Oct 2026", "SESB003", "No purchase bills today.", "4 Kg left", "120.5 Kg", "+₹1,500.00"]) {
            assert.ok(html.includes(text), `missing: ${text}`);
        }
    });

    it("says so when stock is fine", () => {
        assert.ok(buildDailySummaryEmail({ ...report, lowStock: [] }).includes("above the low-stock level"));
    });
});

describe("customer email", () => {
    const farmer = { customerType: "Farmer", farmerName: "Farmer One", contact: "9876543210", address: "Baramati", receivableAmount: 0, payableAmount: 0 };
    const parse = (extra) => customerRegisterSchema.safeParse({ ...farmer, ...extra });

    it("is optional", () => {
        assert.ok(parse({}).success);
        assert.ok(parse({ email: "" }).success);
    });

    it("is trimmed, lower-cased and must be a valid address", () => {
        assert.equal(parse({ email: "  Client@Example.COM " }).data.email, "client@example.com");
        assert.ok(!parse({ email: "not-an-email" }).success);
    });
});

describe("helpers", () => {
    it("writes amounts in Indian words and balances as Dr / Cr", () => {
        assert.equal(amountInWords(1770), "Rupees One Thousand Seven Hundred Seventy Only");
        assert.equal(amountInWords(1069.5), "Rupees One Thousand Sixty Nine and Fifty Paise Only");
        assert.equal(formatDrCr(4000), "₹4,000.00 Dr");
        assert.equal(formatDrCr(-1000), "₹1,000.00 Cr");
        assert.equal(formatDrCr(0), "Nil");
    });

    it("escapes HTML", () => assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;"));

    it("accepts only real YYYY-MM-DD dates for the manual summary trigger", () => {
        assert.ok(isValidIsoDate("2026-10-02"));
        assert.ok(!isValidIsoDate("2026-13-45"));
        assert.ok(!isValidIsoDate("02/10/2026"));
        assert.ok(!isValidIsoDate(undefined));
    });
});
