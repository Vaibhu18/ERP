import { z } from "zod";
import {
    booleanSchema,
    decimalNumberSchema,
    enumSchema,
    objectIdSchema,
    pastOrTodayDateSchema,
    sanitize,
    sanitizeNumber,
} from "./common.validation.js";
import { BILL_TYPES, PAYMENT_MODES } from "./constants.js";

const gstRateSchema = (fieldName = "Rate") =>
    sanitizeNumber(
        z.number({
            error: (issue) => {
                if (issue.input === undefined || issue.input === null || issue.input === "") {
                    return `${fieldName} is required`;
                }
                return `Invalid ${fieldName}`;
            },
        })
            .min(0, `${fieldName} must be between 0 and 100`)
            .max(100, `${fieldName} must be between 0 and 100`)
            .refine(
                (val) => {
                    const parts = val.toString().split(".");
                    const decimalDigits = parts[1] ? parts[1].length : 0;
                    return decimalDigits <= 2;
                },
                `${fieldName} can have at most 2 decimal places`
            )
    );

const purchaseItemBaseSchema = z.object({
    productName: sanitize(
        z.string({ error: "Product name is required" })
            .min(2, "Product name must be at least 2 characters long")
            .max(100, "Product name cannot exceed 100 characters")
    ),
    amount: decimalNumberSchema("Amount", 10, 2),
    cgst: gstRateSchema("CGST").optional(),
    sgst: gstRateSchema("SGST").optional(),
    rate: decimalNumberSchema("Rate", 10, 2),
}).refine((item) => Number(item.amount) > 0, {
    message: "Amount must be greater than 0",
    path: ["amount"],
});

const purchaseItemSchema = z.preprocess((val) => {
    if (val && typeof val === "object" && !Array.isArray(val)) {
        const item = { ...val };
        if (item.CGST !== undefined && item.cgst === undefined) item.cgst = item.CGST;
        if (item.SGST !== undefined && item.sgst === undefined) item.sgst = item.SGST;
        return item;
    }
    return val;
}, purchaseItemBaseSchema);

export const purchaseSchema = z.object({
    date: pastOrTodayDateSchema("Purchase date"),
    custId: objectIdSchema("Customer ID"),
    billType: enumSchema("Bill type", BILL_TYPES).default("Normal"),
    products: z.array(purchaseItemSchema, { error: "Products list is required" })
        .min(1, "A purchase bill must contain at least one product"),
    discount: decimalNumberSchema("Discount", 10, 2).default(0),
    // Amount paid on the bill now: 0 = full credit, more than what is due = advance
    paidAmount: decimalNumberSchema("Paid amount", 10, 2).optional(),
    // Older clients: true = settle what is due on this bill, false = full credit
    isPaid: booleanSchema("isPaid").optional(),
    transactionMode: enumSchema("Transaction mode", PAYMENT_MODES).optional(),
    remark: sanitize(z.string().max(250, "Remark cannot exceed 250 characters.")).optional(),
}).superRefine((data, ctx) => {
    const paysNow = Number(data.paidAmount) > 0 || (data.paidAmount === undefined && data.isPaid);
    if (paysNow && !data.transactionMode) {
        ctx.addIssue({
            code: "custom",
            message: "Payment mode is required when an amount is paid",
            path: ["transactionMode"],
        });
    }

    if (data.billType === "GST") {
        data.products?.forEach((item, index) => {
            if (item.cgst === undefined || item.cgst === null || isNaN(item.cgst)) {
                ctx.addIssue({
                    code: "custom",
                    message: "CGST is required",
                    path: ["products", index, "cgst"],
                });
            }

            if (item.sgst === undefined || item.sgst === null || isNaN(item.sgst)) {
                ctx.addIssue({
                    code: "custom",
                    message: "SGST is required",
                    path: ["products", index, "sgst"],
                });
            }
        });
    }
});

export const updatePurchaseSchema = purchaseSchema;