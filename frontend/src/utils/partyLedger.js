/**
 * Front-end twin of backend/src/services/ledger.service.js, used for live previews.
 * Party balance is one signed number: + receivable (party owes us), − payable (we owe party).
 */

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const signedBalance = (party) => round2(Number(party?.receivableAmount || 0) - Number(party?.payableAmount || 0));

/** Signed change a bill makes to the party balance. kind: "SALE" | "PURCHASE" */
export const billEffect = (kind, total, paid) => (kind === "SALE" ? round2(total - paid) : round2(-(total - paid)));

/**
 * Party balance to preview a bill against. When editing, the current balance already contains
 * this bill, so its own effect is taken out first (the server reverses and re-posts it).
 */
export const balanceExcludingBill = (party, editingBill) => {
    const current = signedBalance(party);
    const sameParty = editingBill && String(editingBill.custId?._id || editingBill.custId) === String(party?._id);
    const p = editingBill?.payment;
    if (!sameParty || !p || p.isLegacy || p.balanceBefore === null || p.balanceBefore === undefined) return current;
    return round2(current - (p.balanceAfter - p.balanceBefore));
};

/**
 * What a bill will do to the party (mirrors the server's FIFO set-off):
 * the opposite balance is set off first, then the amount paid now; the rest is due,
 * and anything paid beyond that becomes an advance.
 */
export const previewBill = ({ kind, balanceBefore, total, paid }) => {
    const dir = kind === "SALE" ? 1 : -1;
    const bill = round2(total);
    const paidNow = round2(Math.max(0, paid));
    const opposite = round2(Math.max(0, -dir * balanceBefore)); // what is already owed the other way
    const setOff = round2(Math.min(opposite, bill));
    const netDue = round2(bill - setOff);
    const due = round2(Math.max(0, bill - paidNow - opposite));
    const extra = round2(Math.max(0, paidNow - netDue));
    const after = round2(balanceBefore + billEffect(kind, bill, paidNow));

    let status = "PARTIAL";
    if (bill > 0 && due === 0) status = "PAID";
    else if (due >= bill) status = "UNPAID";

    return { balanceBefore, bill, setOff, netDue, paid: paidNow, due, extra, after, status };
};

/** "Receivable" / "Payable" / "Settled" wording for a signed balance. */
export const describeBalance = (signed) => {
    const amount = Math.abs(round2(signed));
    if (amount === 0) return { amount: 0, label: "Settled", side: "none" };
    return signed > 0 ? { amount, label: "Receivable", side: "receivable" } : { amount, label: "Payable", side: "payable" };
};

export const BILL_STATUS = {
    PAID: { label: "Paid", className: "bg-emerald-500/10 text-emerald-700 ring-emerald-600/25 dark:text-emerald-400 dark:ring-emerald-400/30" },
    PARTIAL: { label: "Partially paid", className: "bg-amber-500/12 text-amber-700 ring-amber-600/25 dark:text-amber-400 dark:ring-amber-400/30" },
    UNPAID: { label: "Unpaid", className: "bg-rose-500/10 text-rose-700 ring-rose-600/25 dark:text-rose-400 dark:ring-rose-400/30" },
};

const DOC_LABELS = { OPENING: "Opening balance", SALE: "Sale bill", PURCHASE: "Purchase bill", RECEIPT: "Receipt", PAYMENT: "Payment" };

/** Tooltip text for why a bill / transaction can't be edited or deleted. */
export const lockMessage = (lock, noun = "bill") => {
    if (!lock) return "";
    if (lock.reason === "SETTLED") {
        const refs = (lock.settledBy || []).map((d) => `${DOC_LABELS[d.docType] || d.docType} ${d.docNo}`).join(", ");
        return `Settled against ${refs}. Edit or delete that first.`;
    }
    if (lock.reason === "EXPIRED") return `This ${noun} is locked (older than 2 days).`;
    if (lock.reason === "MANAGED") {
        if (lock.source === "PAYROLL") return "Managed from Payroll.";
        if (lock.source === "CLEANING") return "Cleaning team payment. Edit it from Scrap Cleaning.";
        if (lock.source === "EXPENSE") return "Expense payment. Edit it from Expenses.";
        if (lock.source === "ADVANCE") return "Employee advance. Manage it from Employees > Advances.";
        return "Created by a bill. Edit that bill instead.";
    }
    return "Locked";
};

const formatMoney = (n) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Party balance as printed on bills: "₹4,000.00 Dr" (party owes us) / "₹1,000.00 Cr" (we owe party) / "Nil". */
export const formatDrCr = (signed) => {
    const value = round2(signed);
    if (value === 0) return "Nil";
    return `${formatMoney(Math.abs(value))} ${value > 0 ? "Dr" : "Cr"}`;
};

const STATUS_BADGE = {
    PAID: { label: "PAID", tone: "success" },
    PARTIAL: { label: "PARTIALLY PAID", tone: "warning" },
    UNPAID: { label: "UNPAID", tone: "danger" },
};

/**
 * Invoice payment block (meta row, status badge, "Payment & Settlement" grid) from the server's
 * `payment` summary. kind: "SALE" (money received) | "PURCHASE" (money paid).
 */
export const invoicePaymentBlock = (payment, kind, mode) => {
    const p = payment || { status: "UNPAID", paidNow: 0, adjusted: 0, settledLater: 0, due: 0, advance: 0, balanceBefore: null };
    const received = kind === "SALE" ? "Received" : "Paid";
    const status = BILL_STATUS[p.status] || BILL_STATUS.UNPAID;
    const hasBalances = !p.isLegacy && p.balanceBefore !== null && p.balanceBefore !== undefined;

    return {
        meta: [{ label: "Payment", value: p.paidNow > 0 && mode ? `${status.label} · ${mode}` : status.label }],
        status: STATUS_BADGE[p.status] || STATUS_BADGE.UNPAID,
        settlement: {
            title: "Payment & Settlement",
            items: [
                { label: `${received} on bill`, value: formatMoney(p.paidNow) + (p.paidNow > 0 && mode ? ` (${mode})` : "") },
                p.adjusted > 0 && { label: "Adjusted from previous balance", value: formatMoney(p.adjusted) },
                p.settledLater > 0 && { label: `${received} later`, value: formatMoney(p.settledLater) },
                { label: "Balance due on bill", value: formatMoney(p.due), tone: p.due > 0 ? "warning" : "success" },
                p.advance > 0 && { label: "Advance (extra paid)", value: formatMoney(p.advance) },
                hasBalances && { label: "Previous balance", value: formatDrCr(p.balanceBefore) },
                hasBalances && { label: "Closing balance", value: formatDrCr(p.balanceAfter), tone: "accent" },
            ].filter(Boolean),
        },
    };
};
