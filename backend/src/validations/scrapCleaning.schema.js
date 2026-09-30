import { z } from "zod";
import { decimalNumberSchema, enumSchema, objectIdSchema, pastOrTodayDateSchema, sanitize } from "./common.validation.js";
import { PAYMENT_MODES } from "./constants.js";

const remarkSchema = sanitize(
    z.string().max(250, "Remark must be at most 250 characters long")
).optional();

const positive = (schema, fieldName) => schema.refine((val) => val > 0, `${fieldName} must be greater than zero`);

export const cleaningTeamSchema = z.object({
    name: sanitize(
        z.string({ error: "Team name is required" })
            .min(2, "Team name must be at least 2 characters long")
            .max(50, "Team name must be at most 50 characters long")
    ),
    members: z
        .array(objectIdSchema("Team member"), { error: "Team members are required" })
        .min(1, "Select at least one cleaner for the team")
        .refine((ids) => new Set(ids).size === ids.length, "A cleaner can be added to the team only once"),
    remark: remarkSchema,
});

export const scrapCleaningEntrySchema = z.object({
    teamId: objectIdSchema("Cleaning team"),
    date: pastOrTodayDateSchema("Date"),
    weight: positive(decimalNumberSchema("Weight (kg)", 10, 3), "Weight"),
    rate: positive(decimalNumberSchema("Rate", 7, 2), "Rate"),
    remark: remarkSchema,
});

export const cleaningPaymentSchema = z.object({
    teamId: objectIdSchema("Cleaning team"),
    date: pastOrTodayDateSchema("Payment date"),
    amount: positive(decimalNumberSchema("Amount", 10, 2), "Amount"),
    paymentMode: enumSchema("Payment mode", PAYMENT_MODES),
    receivedBy: objectIdSchema("Received by"),
    remark: remarkSchema,
});
