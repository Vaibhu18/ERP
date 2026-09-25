import { z } from "zod";
import { enumSchema, sanitize } from "./common.validation.js";
import { PRODUCT_UNITS } from "./constants.js";

export const productRegisterSchema = z.object({
    name: sanitize(z
        .string({ error: "Product name is required" })
        .min(2, "Product name must be at least 2 characters long")
        .regex(/^[A-Za-z0-9().-\s]+$/, "Please enter a valid product name")
    ),
    unit: enumSchema("Unit", PRODUCT_UNITS)
});

export const updateProductSchema = productRegisterSchema;
