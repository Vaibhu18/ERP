/** "₹1,23,456.00" — Indian grouping, fixed decimals. */
export const formatINR = (value, decimals = 2) =>
    `₹${Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    })}`;

/** "30 Sept 2026" — short Indian date; `fallback` when the value is missing or invalid. */
export const formatDateIN = (value, fallback = "—") => {
    if (!value) return fallback;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return fallback;
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const ONES = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

// 0–999 in words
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

// Whole number in words using the Indian system (Crore, Lakh, Thousand)
const integerToWords = (n) => {
    if (n === 0) return "Zero";
    const parts = [];
    for (const [size, label] of [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]]) {
        if (n >= size) {
            // Crore can exceed 999 (e.g. 1500 Crore), so recurse for the leading part
            const lead = Math.floor(n / size);
            parts.push(`${lead > 999 ? integerToWords(lead) : chunkToWords(lead)} ${label}`);
            n %= size;
        }
    }
    if (n > 0) parts.push(chunkToWords(n));
    return parts.join(" ");
};

/** "Rupees One Thousand Sixty Nine and Fifty Paise Only" — amount in words for invoices and slips. */
export const amountInWords = (value) => {
    const totalPaise = Math.round(Math.abs(Number(value) || 0) * 100);
    const rupees = Math.floor(totalPaise / 100);
    const paise = totalPaise % 100;
    let words = `Rupees ${integerToWords(rupees)}`;
    if (paise > 0) words += ` and ${chunkToWords(paise)} Paise`;
    return `${words} Only`;
};

const trimZeros = (n) => String(Number(n.toFixed(2)));

/** "₹1.25 L", "₹3.4 Cr", "₹12K" — Indian compact amounts for chart axes and tight spaces. */
export const formatCompactINR = (value) => {
    const n = Number(value || 0);
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 10000000) return `${sign}₹${trimZeros(abs / 10000000)} Cr`;
    if (abs >= 100000) return `${sign}₹${trimZeros(abs / 100000)} L`;
    if (abs >= 1000) return `${sign}₹${trimZeros(abs / 1000)}K`;
    return `${sign}₹${abs.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
};

/** Whole rupees for headline figures; paise stay available in tooltips (formatINR). */
export const formatINRWhole = (value) => formatINR(value, 0);

/** Signed percentage change from `previous` to `current`; null when there is nothing to compare against. */
export const percentChange = (current, previous) => {
    const before = Number(previous || 0);
    if (!before) return null;
    return ((Number(current || 0) - before) / Math.abs(before)) * 100;
};
