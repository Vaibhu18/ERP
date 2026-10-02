import nodemailer from "nodemailer";
import BRAND from "../config/brand.js";
import ENV from "../config/env.js";
import "../models/customer.model.js"; // registered for populate()
import "../models/product.model.js"; // registered for populate()
import Purchase from "../models/purchase.model.js";
import Sell from "../models/sell.model.js";
import { runInBackground } from "../utils/background.js";
import { withPaymentSummaries } from "./bill.service.js";
import { getDailyReportData } from "./dailyReport.service.js";
import { buildDailySummaryEmail } from "./emailTemplates/dailySummaryTemplate.js";
import { logoAttachments } from "./emailTemplates/emailShell.js";
import { formatDateIN, formatINR } from "./emailTemplates/emailTokens.js";
import { buildPurchaseBillEmail, supplierName } from "./emailTemplates/purchaseBillTemplate.js";
import { buildSaleBillEmail, customerName } from "./emailTemplates/saleBillTemplate.js";
import { buildVoucherEmail } from "./emailTemplates/voucherTemplate.js";
import { loadVoucher } from "./voucher.service.js";

/**
 * Email notifications: bill emails (sale / purchase), vouchers for every other money movement
 * (receipts, payments, salary, advances, expenses, cleaning payments) and the daily summary.
 * Nothing here throws - a failed email is logged and reported in the returned `{ success, reason }`,
 * so it can never affect the bill that triggered it.
 */

const emailConfigured = () => Boolean(ENV.EMAIL_USER && ENV.EMAIL_PASS);

let transporter = null;
const getTransporter = () => {
    transporter ??= nodemailer.createTransport({
        service: ENV.EMAIL_SERVICE,
        auth: { user: ENV.EMAIL_USER, pass: ENV.EMAIL_PASS },
        // A dead SMTP server must not hold a serverless function (or a socket) open for minutes
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
    });
    return transporter;
};

const fromAddress = () => ENV.EMAIL_FROM || `"${BRAND.companyName.replace(/"/g, "")}" <${ENV.EMAIL_USER}>`;

/** Sends one HTML email (with the inline logo). Returns `{ success, ... }`, never throws. */
export const sendEmail = async ({ to, subject, html, replyTo }) => {
    if (!emailConfigured()) {
        console.warn("[Email] EMAIL_USER / EMAIL_PASS are not set; email skipped.");
        return { success: false, reason: "SMTP_NOT_CONFIGURED" };
    }
    const recipients = [].concat(to || []).filter(Boolean);
    if (recipients.length === 0) {
        console.warn("[Email] No recipient; email skipped.");
        return { success: false, reason: "NO_RECIPIENTS" };
    }

    try {
        const info = await getTransporter().sendMail({
            from: fromAddress(),
            to: recipients,
            subject,
            html,
            ...(replyTo ? { replyTo } : {}),
            attachments: logoAttachments(),
        });
        console.log(`[Email] Sent "${subject}" to ${recipients.join(", ")} (${info.messageId})`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error(`[Email] Could not send "${subject}":`, error.message);
        return { success: false, reason: "SEND_FAILED", error: error.message };
    }
};

// Bill kinds: model, party populate, template, subject wording
const BILL_KINDS = {
    SALE: {
        Model: Sell,
        populate: [
            { path: "custId", select: "customerCode customerType farmerName companyName ownerName contact email address gstin" },
            { path: "products.productId", select: "name unit" },
        ],
        build: buildSaleBillEmail,
        label: "Sale Bill",
        clientLabel: "Sale Invoice",
        partyName: customerName,
    },
    PURCHASE: {
        Model: Purchase,
        populate: [{ path: "custId", select: "customerCode customerType farmerName companyName ownerName contact email address gstin" }],
        build: buildPurchaseBillEmail,
        label: "Purchase Bill",
        clientLabel: "Purchase Bill",
        partyName: supplierName,
    },
};

/**
 * Emails a saved bill: one message to the owner(s) and, when the customer / supplier has an email address,
 * a separate copy to them (so addresses are never shared between recipients). Each is independent: a
 * failure on one does not stop the other. kind: "SALE" | "PURCHASE". Re-reads the bill so the figures are
 * the posted ones.
 */
export const sendBillEmail = async (kind, billId, { updated = false } = {}) => {
    const cfg = BILL_KINDS[kind];
    const bill = await cfg.Model.findById(billId).populate(cfg.populate).lean();
    if (!bill) {
        console.warn(`[Email] ${cfg.label} ${billId} not found; email skipped.`);
        return { success: false, reason: "NOT_FOUND" };
    }

    // Same payment summary the bill screen and PDF use (set-off, previous / closing balance)
    const [withPayment] = await withPaymentSummaries([bill], kind);
    const tidy = (text) => text.replace(/\s+/g, " ").trim();
    const results = {};

    if (ENV.OWNER_NOTIFICATION_EMAILS.length > 0) {
        const subject = tidy(`${updated ? "Updated " : ""}${cfg.label} ${bill.billNo || ""} · ${cfg.partyName(bill.custId)} · ${formatINR(bill.totalAmount)} · ${formatDateIN(bill.date)}`);
        results.owner = await sendEmail({ to: ENV.OWNER_NOTIFICATION_EMAILS, subject, html: cfg.build(withPayment, { updated }) });
    }

    const clientEmail = bill.custId?.email;
    if (ENV.CLIENT_BILL_EMAILS_ENABLED && clientEmail) {
        const subject = tidy(`${updated ? "Updated " : ""}${cfg.clientLabel} ${bill.billNo || ""} · ${BRAND.companyName} · ${formatINR(bill.totalAmount)} · ${formatDateIN(bill.date)}`);
        results.client = await sendEmail({
            to: clientEmail,
            subject,
            html: cfg.build(withPayment, { updated, audience: "client" }),
            replyTo: BRAND.email || undefined,
        });
    }

    return results;
};

/**
 * Fire-and-forget bill email for controllers: call after the bill's transaction has committed.
 * Returns immediately; delivery happens in the background and failures are only logged.
 */
export const queueBillEmail = (kind, billId, options) => {
    if (!emailConfigured()) return;
    runInBackground(() => sendBillEmail(kind, billId, options), `Email ${kind} ${billId}`);
};

const tidyText = (text) => text.replace(/\s+/g, " ").trim();
const ACTION_PREFIX = { recorded: "", updated: "Updated ", deleted: "Deleted " };

/** Emails the owner(s) one voucher (see voucher.service.js). action: "recorded" | "updated" | "deleted". */
export const sendVoucherEmail = async (voucher, action = "recorded") => {
    if (!voucher) return { success: false, reason: "NOT_FOUND" };
    if (ENV.OWNER_NOTIFICATION_EMAILS.length === 0) return { success: false, reason: "NO_RECIPIENTS" };
    return sendEmail({
        to: ENV.OWNER_NOTIFICATION_EMAILS,
        subject: tidyText(`${ACTION_PREFIX[action] ?? ""}${voucher.subject}`),
        html: buildVoucherEmail(voucher, { action }),
    });
};

/**
 * Fire-and-forget voucher email for a saved record: call after its transaction has committed.
 * kind: "PARTY" (receipt / payment) | "SALARY" | "ADVANCE" | "EXPENSE" | "CLEANING". Reads the record back so the
 * figures are the posted ones. Never throws and never delays the response.
 */
export const queueVoucherEmail = (kind, id, { action = "recorded" } = {}) => {
    if (!emailConfigured()) return;
    runInBackground(async () => sendVoucherEmail(await loadVoucher(kind, id), action), `Email ${kind} ${id}`);
};

/**
 * Captures a voucher BEFORE its record is deleted (the data is gone afterwards). Await it, then pass the
 * result to queueVoucherEmailFrom once the delete has committed. Resolves to null when email is off or the read fails.
 */
export const snapshotVoucher = async (kind, id) => {
    if (!emailConfigured()) return null;
    try {
        return await loadVoucher(kind, id, { deleted: true });
    } catch (error) {
        console.error(`[Email] Could not capture ${kind} ${id} before delete:`, error.message);
        return null;
    }
};

/** Fire-and-forget email for an already-built voucher (a snapshot, or an advance). */
export const queueVoucherEmailFrom = (voucher, { action = "recorded" } = {}) => {
    if (!voucher || !emailConfigured()) return;
    runInBackground(() => sendVoucherEmail(voucher, action), `Email voucher ${voucher.number}`);
};

/** Builds and sends the daily summary for `isoDate` (default: today in India). */
export const sendDailySummaryEmail = async (isoDate) => {
    try {
        const report = await getDailyReportData(isoDate);
        const subject = `Daily Summary · ${BRAND.companyName} · ${formatDateIN(`${report.dateString}T00:00:00.000Z`)}`;
        return await sendEmail({ to: ENV.OWNER_NOTIFICATION_EMAILS, subject, html: buildDailySummaryEmail(report) });
    } catch (error) {
        console.error("[Email] Daily summary failed:", error.message);
        return { success: false, reason: "REPORT_FAILED", error: error.message };
    }
};
