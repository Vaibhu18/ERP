import { z } from "zod";
import { decimalNumberSchema, enumSchema, pastOrTodayDateSchema, sanitize, sanitizeNumber } from "./common.validation.js";
import { BILL_TYPES, EXPENSE_CATEGORIES, PAYMENT_MODES } from "./constants.js";

const optionalText = (fieldName, max) =>
    sanitize(z.string().max(max, `${fieldName} cannot exceed ${max} characters`)).optional();

// Blank means 0%
const gstRateSchema = (fieldName) =>
    sanitizeNumber(
        z.number({ error: `Invalid ${fieldName}` })
            .min(0, `${fieldName} must be between 0 and 100`)
            .max(100, `${fieldName} must be between 0 and 100`)
            .optional()
    );

const expenseItemSchema = z.object({
    description: sanitize(
        z.string({ error: "Enter what the money was spent on" })
            .min(2, "Description must be at least 2 characters long")
            .max(100, "Description cannot exceed 100 characters")
    ),
    quantity: decimalNumberSchema("Quantity", 10, 3).refine((v) => v > 0, "Quantity must be greater than 0"),
    rate: decimalNumberSchema("Rate", 10, 2).refine((v) => v > 0, "Rate must be greater than 0"),
    cgst: gstRateSchema("CGST"),
    sgst: gstRateSchema("SGST"),
});

export const expenseSchema = z.object({
    date: pastOrTodayDateSchema("Expense date"),
    category: enumSchema("Category", EXPENSE_CATEGORIES),
    paidTo: optionalText("Paid to", 100),
    billNo: optionalText("Bill number", 50),
    billType: enumSchema("Bill type", BILL_TYPES).default("Normal"),
    items: z.array(expenseItemSchema, { error: "Expense items are required" }).min(1, "Add at least one expense item"),
    paymentMode: enumSchema("Payment mode", PAYMENT_MODES),
    remark: optionalText("Remark", 250),
});
