import { z } from "zod";
import { decimalNumberSchema, enumSchema, objectIdSchema, pastOrTodayDateSchema, sanitizeNumber } from "./common.validation.js";
import { PRODUCT_UNITS, PRODUCTION_SHIFTS } from "./constants.js";

const commonFields = {
    date: pastOrTodayDateSchema("Production date"),
    productId: objectIdSchema("Product ID"),
    shift: enumSchema("Shift", PRODUCTION_SHIFTS)
};

const unitUnionSchema = z.discriminatedUnion("unit", [
    z.object({
        unit: z.literal("QTY"),
        quantity: sanitizeNumber(
            z.number({
                error: (issue) => {
                    if (issue.input === undefined || issue.input === null || issue.input === "") {
                        return `Quantity is required`;
                    }

                    return `Invalid Quantity`;
                },
            })
                .min(0, "Quantity cannot be negative.")
                .refine(
                    (val) => Number.isInteger(val),
                    "Quantity must be a whole number (decimals are not allowed for QTY)"
                )
        ),
        ...commonFields
    }),

    z.object({
        unit: z.literal("WEIGHT"),
        weight: decimalNumberSchema("Weight", 7, 2),
        ...commonFields
    })
]);

export const productionSchema = z
    .object({
        unit: enumSchema("Unit", PRODUCT_UNITS)
    })
    .passthrough()
    .pipe(unitUnionSchema);

export const updateProductionSchema = productionSchema;