import { z } from "zod";
import { decimalNumberSchema, enumSchema, objectIdSchema, sanitizeNumber } from "./common.validation.js";
import { PRODUCT_UNITS } from "./constants.js";

const commonFields = {
    productId: objectIdSchema("Product ID"),
};

const unitUnionSchema = z.discriminatedUnion("unit", [
    z.object({
        unit: z.literal("QTY"),
        availableStock: sanitizeNumber(
            z.number({
                error: (issue) => {
                    if (issue.input === undefined || issue.input === null || issue.input === "") {
                        return `Available Stock is required`;
                    }

                    return `Invalid Available Stock`;
                },
            })
                .min(0, "Available Stock cannot be negative.")
                .refine(
                    (val) => Number.isInteger(val),
                    "Available Stock must be a whole number (decimals are not allowed for QTY)"
                )
        ),
        ...commonFields
    }),

    z.object({
        unit: z.literal("WEIGHT"),
        availableStock: decimalNumberSchema("Available Stock", 10, 2),
        ...commonFields
    })
]);

export const storeSchema = z
    .object({
        unit: enumSchema("Unit", PRODUCT_UNITS)
    })
    .passthrough()
    .pipe(unitUnionSchema);