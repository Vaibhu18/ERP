import { z } from "zod";
import { decimalNumberSchema, enumSchema, objectIdSchema, pastOrTodayDateSchema, sanitize, sanitizeNumber } from "./common.validation.js";
import { PAYMENT_MODES } from "./constants.js";

export const paymentSchema = z.object({
    date: pastOrTodayDateSchema("Payment date"),
    paymentMonth: sanitize(
        z.string({ error: "Payment month is required", })
            .min(1, "Payment month is required")
            .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Please enter a valid payment month (YYYY-MM)")
            .refine((val) => {
                const today = new Date();
                const currentYear = today.getFullYear();
                const currentMonth = String(today.getMonth() + 1).padStart(2, '0');
                const currentYYYYMM = `${currentYear}-${currentMonth}`;
                return val <= currentYYYYMM;
            }, {
                message: "Payment month cannot be in the future",
            })
    ),
    empId: objectIdSchema("Employee ID"),
    totalPayableDays: sanitizeNumber(
        z.number({
            error: (issue) => {
                if (issue.input === undefined || issue.input === null || issue.input === "") {
                    return `Total payable days are required`;
                }

                return `Invalid total payable days`;
            },
        })
            .min(0, "Total payable days cannot be negative")
            .max(31, "Total payable days cannot be greater than 31")
            .multipleOf(0.5, "Total payable days must be a whole or half day (e.g., 24 or 24.5)")
    ),
    perDay: decimalNumberSchema("Per Day", 7, 2),
    advancedAmount: decimalNumberSchema("Advanced Amount", 10, 2),
    netPayableAmount: decimalNumberSchema("Net Payable Amount", 10, 2),
    paymentMode: enumSchema("Payment mode", PAYMENT_MODES),
});

export const updatePaymentSchema = paymentSchema;