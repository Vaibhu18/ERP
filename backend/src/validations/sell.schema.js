import { z } from "zod";
import { booleanSchema, decimalNumberSchema, enumSchema, objectIdSchema, pastOrTodayDateSchema, sanitize, sanitizeNumber } from "./common.validation.js";
import { PAYMENT_MODES, PRODUCT_UNITS } from "./constants.js";

const commonSellItemFields = {
    productId: objectIdSchema("Product ID"),
    rate: decimalNumberSchema("Rate", 10, 2),
};

const sellItemUnionSchema = z.discriminatedUnion("unit", [
    z.object({
        unit: z.literal("QTY"),
        quantity: sanitizeNumber(
            z.number({
                error: (issue) => {
                    if (issue.input === undefined || issue.input === null || issue.input === "") {
                        return "Quantity is required";
                    }

                    return "Invalid Quantity";
                },
            })
                .min(1, "Quantity must be at least 1")
                .refine(
                    (val) => Number.isInteger(val),
                    "Quantity must be a whole number (decimals are not allowed for QTY)"
                )
        ),
        ...commonSellItemFields
    }),

    z.object({
        unit: z.literal("WEIGHT"),
        weight: decimalNumberSchema("Weight", 7, 2),
        ...commonSellItemFields
    })
]);

const sellItemSchema = z
    .object({
        unit: enumSchema("Unit", PRODUCT_UNITS)
    })
    .passthrough()
    .pipe(sellItemUnionSchema);

export const sellSchema = z.object({
    date: pastOrTodayDateSchema("Sale date"),
    custId: objectIdSchema("Customer ID"),
    products: z.array(sellItemSchema, { error: "Products list is required" })
        .min(1, "A sale bill must contain at least one product"),
    discount: decimalNumberSchema("Discount", 10, 2).default(0),
    // Amount received on the bill now: 0 = full credit, more than what is due = advance
    paidAmount: decimalNumberSchema("Paid amount", 10, 2).optional(),
    // Older clients: true = settle what is due on this bill, false = full credit
    isPaid: booleanSchema("isPaid").optional(),
    transactionMode: enumSchema("Transaction mode", PAYMENT_MODES).optional(),
    remark: sanitize(z.string().max(250, "Remark cannot exceed 250 characters.")).optional(),
}).refine((data) => !(Number(data.paidAmount) > 0 || (data.paidAmount === undefined && data.isPaid)) || !!data.transactionMode, {
    message: "Payment mode is required when an amount is received",
    path: ["transactionMode"],
});

export const updateSellSchema = sellSchema;
