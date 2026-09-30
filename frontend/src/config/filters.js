import { PAYMENT_MODES } from "@/validations/constants";

/** Filter options shared by list pages. "ALL" means no filter. */

// Sales invoices and purchase bills
export const PAYMENT_STATUS_OPTIONS = [
    { value: "ALL", label: "All statuses" },
    { value: "PAID", label: "Paid" },
    { value: "PARTIAL", label: "Partially paid" },
    { value: "UNPAID", label: "Unpaid" },
];

// Purchase bills only
export const BILL_TYPE_OPTIONS = [
    { value: "ALL", label: "All bill types" },
    { value: "Normal", label: "Normal" },
    { value: "GST", label: "GST" },
];

// Transactions
export const TRANSACTION_TYPE_OPTIONS = [
    { value: "ALL", label: "Credit & debit" },
    { value: "Credit", label: "Credit (In)" },
    { value: "Debit", label: "Debit (Out)" },
];

export const PAYMENT_MODE_OPTIONS = [
    { value: "ALL", label: "All modes" },
    ...PAYMENT_MODES.map((mode) => ({ value: mode, label: mode })),
];

/** Label of the chosen option, or "" when the filter is off (for export summaries). */
export const optionLabel = (options, value) =>
    value === "ALL" ? "" : options.find((option) => option.value === value)?.label || "";
