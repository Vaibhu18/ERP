import { formatINR } from "@/utils/format";

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** "12.5 kg" — up to 3 decimals, Indian grouping. */
export const formatKg = (value) =>
    `${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg`;

/**
 * Team balance in words. Positive = we owe the team (payable), negative = paid ahead of work (advance).
 * → { label: "Payable" | "Advance" | "Settled", amount, text, tone }
 */
export const describeBalance = (balance) => {
    const value = round2(balance);
    if (value > 0) return { label: "Payable", amount: value, text: `${formatINR(value)} payable`, tone: "warning" };
    if (value < 0) return { label: "Advance", amount: -value, text: `${formatINR(-value)} advance`, tone: "info" };
    return { label: "Settled", amount: 0, text: "Settled", tone: "success" };
};

export const BALANCE_TONE_CLASSES = {
    warning: "text-amber-600 dark:text-amber-400",
    info: "text-blue-600 dark:text-blue-400",
    success: "text-emerald-600 dark:text-emerald-400",
};

/** Bills and payments can be edited for 2 days after creation (enforced by the API as well). */
export const EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

export const isEditLocked = (record) =>
    Date.now() - new Date(record?.createdAt || record?.date || 0).getTime() > EDIT_WINDOW_MS;

export const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** API dates are UTC midnight; show them as the calendar day they represent. */
export const toDateInput = (value) => (value ? String(value).slice(0, 10) : todayISO());
