import { z } from "zod";
import { decimalNumberSchema, enumSchema, objectIdSchema, pastOrTodayDateSchema, sanitize } from "./common.validation.js";
import { PAYMENT_MODES, TRANSACTION_TYPES } from "./constants.js";

export const transactionSchema = z.preprocess((val) => {
    if (val && typeof val === "object") {
        const mode = val.paymentMode || val.transactionMode;
        if (mode) {
            val.paymentMode = mode;
            val.transactionMode = mode;
        }
    }
    return val;
}, z.object({
    date: pastOrTodayDateSchema("Transaction date"),
    custId: objectIdSchema("Customer ID"),
    totalAmount: decimalNumberSchema("Total Amount", 10, 2),
    paymentMode: enumSchema("Payment mode", PAYMENT_MODES),
    transactionMode: enumSchema("Transaction mode", PAYMENT_MODES).optional(),
    transactionType: enumSchema("Transaction type", TRANSACTION_TYPES),
    remark: sanitize(z.string().max(250, "Remark cannot exceed 250 characters.")).optional(),
}));

export const updateTransactionSchema = transactionSchema;