// Design tokens and formatting helpers for HTML emails.
// Colours mirror the bill PDFs (frontend/src/lib/pdf/theme.js) so an emailed bill looks like the printed one.

export const EMAIL_TOKENS = {
    accent: "#534685",
    accentSoft: "#efedf6",
    ink: "#0f172a",
    text: "#334155",
    muted: "#64748b",
    faint: "#94a3b8",
    line: "#e2e8f0",
    surface: "#f8fafc",
    page: "#f1f0f6",
    white: "#ffffff",
    success: "#15803d",
    successSoft: "#dcfce7",
    warning: "#b45309",
    warningSoft: "#fef3c7",
    danger: "#b91c1c",
    dangerSoft: "#fee2e2",
    fontStack: "'Noto Sans', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

const T = EMAIL_TOKENS;

/** Colour for a tone name (success / warning / danger / accent), used for values in grids and totals. */
export const toneColor = (tone) => ({ success: T.success, warning: T.warning, danger: T.danger, accent: T.accent })[tone] || T.ink;

/** Escapes text before it goes into HTML: party names, remarks and product names are user input. */
export const esc = (value) =>
    String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

/** "₹1,23,456.00" - Indian grouping, fixed decimals. */
export const formatINR = (value, decimals = 2) =>
    `₹${Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    })}`;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Party balance as printed on bills: "₹4,000.00 Dr" (party owes us) / "₹1,000.00 Cr" (we owe party) / "Nil". */
export const formatDrCr = (signed) => {
    const value = round2(signed);
    if (value === 0) return "Nil";
    return `${formatINR(Math.abs(value))} ${value > 0 ? "Dr" : "Cr"}`;
};

/** "30 Sept 2026". Bill dates are stored as UTC midnight, so they are read in UTC. */
export const formatDateIN = (value, { timeZone = "UTC", fallback = "—" } = {}) => {
    if (!value) return fallback;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return fallback;
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone });
};

/** "06:00 PM" in India. */
export const formatTimeIST = (value = new Date()) =>
    new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

const ONES = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const chunkToWords = (n) => {
    const words = [];
    if (n >= 100) {
        words.push(ONES[Math.floor(n / 100)], "Hundred");
        n %= 100;
    }
    if (n >= 20) {
        words.push(TENS[Math.floor(n / 10)]);
        n %= 10;
    }
    if (n > 0) words.push(ONES[n]);
    return words.join(" ");
};

const integerToWords = (n) => {
    if (n === 0) return "Zero";
    const parts = [];
    for (const [size, label] of [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]]) {
        if (n >= size) {
            const lead = Math.floor(n / size);
            parts.push(`${lead > 999 ? integerToWords(lead) : chunkToWords(lead)} ${label}`);
            n %= size;
        }
    }
    if (n > 0) parts.push(chunkToWords(n));
    return parts.join(" ");
};

/** "Rupees One Thousand Sixty Nine and Fifty Paise Only" - same wording as the printed bills. */
export const amountInWords = (value) => {
    const totalPaise = Math.round(Math.abs(Number(value) || 0) * 100);
    const rupees = Math.floor(totalPaise / 100);
    const paise = totalPaise % 100;
    let words = `Rupees ${integerToWords(rupees)}`;
    if (paise > 0) words += ` and ${chunkToWords(paise)} Paise`;
    return `${words} Only`;
};

/** Status pill, same tones as the bill badges. */
export const badge = (label, tone = "accent") => {
    const palette = {
        success: [T.successSoft, T.success],
        warning: [T.warningSoft, T.warning],
        danger: [T.dangerSoft, T.danger],
        accent: [T.accentSoft, T.accent],
    }[tone] || [T.accentSoft, T.accent];
    return `<span style="display:inline-block;padding:3px 10px;border-radius:12px;background-color:${palette[0]};color:${palette[1]};font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">${esc(label)}</span>`;
};
