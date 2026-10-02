import { badge, formatDrCr, formatINR } from "./emailTokens.js";

/**
 * Payment block of a bill (meta row, status pill, "Payment & Settlement" grid) from the ledger's
 * `payment` summary (services/ledger.service.js summarizeBill). Port of invoicePaymentBlock in
 * frontend/src/utils/partyLedger.js, so the email states the same figures as the printed bill.
 * kind: "SALE" (money received) | "PURCHASE" (money paid).
 */
const STATUS = {
    PAID: { label: "Paid", pill: "PAID", tone: "success" },
    PARTIAL: { label: "Partially paid", pill: "PARTIALLY PAID", tone: "warning" },
    UNPAID: { label: "Unpaid", pill: "UNPAID", tone: "danger" },
};

export const billPaymentBlock = (payment, kind, mode) => {
    const p = payment || { status: "UNPAID", paidNow: 0, adjusted: 0, settledLater: 0, due: 0, advance: 0, balanceBefore: null };
    const received = kind === "SALE" ? "Received" : "Paid";
    const status = STATUS[p.status] || STATUS.UNPAID;
    const hasBalances = !p.isLegacy && p.balanceBefore !== null && p.balanceBefore !== undefined;

    return {
        meta: [{ label: "Payment", value: p.paidNow > 0 && mode ? `${status.label} · ${mode}` : status.label }],
        status: badge(status.pill, status.tone),
        settlement: {
            title: "Payment & Settlement",
            items: [
                { label: `${received} on bill`, value: formatINR(p.paidNow) + (p.paidNow > 0 && mode ? ` (${mode})` : "") },
                p.adjusted > 0 && { label: "Adjusted from previous balance", value: formatINR(p.adjusted) },
                p.settledLater > 0 && { label: `${received} later`, value: formatINR(p.settledLater) },
                { label: "Balance due on bill", value: formatINR(p.due), tone: p.due > 0 ? "warning" : "success" },
                p.advance > 0 && { label: "Advance (extra paid)", value: formatINR(p.advance) },
                hasBalances && { label: "Previous balance", value: formatDrCr(p.balanceBefore) },
                hasBalances && { label: "Closing balance", value: formatDrCr(p.balanceAfter), tone: "accent" },
            ].filter(Boolean),
        },
    };
};
