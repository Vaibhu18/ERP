import { amountInWords, formatDateIN } from "@/utils/format";
import { downloadPdf } from "@/lib/pdf/download";

const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

/** "2026-09" → "September 2026" */
export const formatMonthLabel = (monthStr) => {
    if (!monthStr) return "";
    const [year, month] = String(monthStr).split("-");
    if (!month) return monthStr;
    return `${MONTH_NAMES[parseInt(month, 10) - 1] || month} ${year}`;
};

const round2 = (n) => Number((Number(n) || 0).toFixed(2));
const shortId = (id, length = 6) => String(id || "").slice(-length).toUpperCase();
const numberOrNull = (value) => (value === undefined || value === null || value === "" ? null : Number(value));

// Only the last 4 digits of Aadhaar may be shown on documents
const maskAadhaar = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length >= 4 ? `XXXX XXXX ${digits.slice(-4)}` : "";
};

/**
 * One normalised salary slip for both sources:
 *  - a paid Payment document (employee populated in `empId`), and
 *  - a pending payroll row (employee fields at the top level) → a DRAFT slip.
 * The preview modal and the PDF both render from this, so they always agree.
 */
export const buildSalarySlip = (record) => {
    if (!record) return null;

    const isPaid = Boolean(record.empId && typeof record.empId === "object");
    const emp = isPaid ? record.empId : record;
    const month = record.paymentMonth || "";
    const [year, monthNo] = month.split("-").map(Number);
    const hasPeriod = Boolean(year && monthNo);
    const daysInMonth = hasPeriod ? new Date(year, monthNo, 0).getDate() : null;

    const fullDays = numberOrNull(record.fullDays);
    const halfDays = numberOrNull(record.halfDays);
    const payableDays = Number(record.totalPayableDays ?? (Number(fullDays || 0) + Number(halfDays || 0) * 0.5));
    const perDay = Number(record.perDay ?? emp.perDay ?? 0);
    const gross = round2(record.grossSalary ?? payableDays * perDay);
    const advanceDeducted = round2(record.advancedAmount);
    const net = round2(record.netPayableAmount ?? Math.max(0, gross - advanceDeducted));

    // Paid slips use the balance snapshotted at payment time; drafts use the current standing advance
    const advanceBefore = numberOrNull(isPaid ? record.advanceBalanceBefore : (record.standingAdvance ?? emp.advancedAmount));
    const advanceAfter = advanceBefore === null ? null : round2(Math.max(0, advanceBefore - advanceDeducted));

    const monthKey = month.replace("-", "");
    const empCode = emp.employeeCode || shortId(emp._id || emp.id);
    const transactionId = record.transactionId?._id || record.transactionId;

    return {
        isPaid,
        slipNo: isPaid ? `PS-${monthKey}-${shortId(record._id)}` : `DRAFT-${monthKey}-${empCode}`,
        month,
        monthLabel: formatMonthLabel(month),
        periodLabel: hasPeriod
            ? `${formatDateIN(new Date(year, monthNo - 1, 1))} – ${formatDateIN(new Date(year, monthNo - 1, daysInMonth))}`
            : "",
        employee: {
            name: emp.name || record.name || "Employee",
            code: empCode,
            contact: emp.contact || "",
            gender: emp.gender || "",
            qualification: emp.qualification || "",
            pan: String(emp.panNo || "").toUpperCase(),
            aadhaar: maskAadhaar(emp.adharNo),
        },
        attendance: { daysInMonth, fullDays, halfDays, payableDays },
        earnings: { perDay: round2(perDay), gross },
        deductions: { advance: advanceDeducted, total: advanceDeducted },
        net,
        netInWords: amountInWords(net),
        advance: { before: advanceBefore, deducted: advanceDeducted, after: advanceAfter },
        payment: {
            date: isPaid ? formatDateIN(record.date) : "",
            mode: isPaid ? record.paymentMode || "" : "",
            disbursedBy: isPaid ? record.createdBy?.name || "" : "",
            reference: transactionId ? `TXN-${shortId(transactionId, 8)}` : "",
        },
        fileName: `Salary_Slip_${emp.name || "Employee"}_${month}${isPaid ? "" : "_DRAFT"}`,
    };
};

/** Lazily loaded PDF template (keeps the PDF engine out of the main bundle). */
export const loadSalarySlipDocument = () => import("../pdf/SalarySlipDocument");

/** Builds the slip for a payment / pending payroll row and downloads it as a PDF. */
export const downloadSalarySlip = (record) => {
    const slip = buildSalarySlip(record);
    return downloadPdf(loadSalarySlipDocument, { slip }, slip.fileName);
};
