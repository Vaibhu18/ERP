import { z } from "zod";
import { addressSchema, decimalNumberSchema, enumSchema, nameSchema, numberSchema, optionalEmailSchema, sanitize } from "./common.validation.js";
import { CUSTOMER_TYPE } from "./constants.js";

const commonFields = {
    contact: numberSchema("Mobile number", 10),
    email: optionalEmailSchema,
    address: addressSchema("Address"),
    receivableAmount: decimalNumberSchema("Receivable Amount", 10, 2),
    payableAmount: decimalNumberSchema("Payable Amount", 10, 2)
};

const unionSchema = z.discriminatedUnion("customerType", [
    z.object({
        customerType: z.literal("Farmer"),
        farmerName: nameSchema("Farmer name"),
        ...commonFields
    }),

    z.object({
        customerType: z.literal("Party"),
        companyName: sanitize(z
            .string({ error: "Company name is required" })
            .min(2, "Company name must be at least 2 characters long")
            .regex(/^[A-Za-z().-\s]+$/, "Please enter a valid company name")
        ),
        ownerName: nameSchema("Owner / Contact person name"),
        gstin: sanitize(z
            .string({ error: "GSTIN is required" })
            .min(1, "GSTIN is required")
            .regex(/^[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}[1-9A-Za-z]{1}[Zz]{1}[0-9A-Za-z]{1}$/, "Please enter a valid 15-character GSTIN format.")
            .transform((val) => val.toUpperCase())
        ),
        ...commonFields
    })
]);

export const customerRegisterSchema = z
    .object({
        customerType: enumSchema("Customer Type", CUSTOMER_TYPE)
    })
    .passthrough()
    .pipe(unionSchema)
    .refine(
        (data) => {
            const rec = Number(data.receivableAmount || 0);
            const pay = Number(data.payableAmount || 0);
            return !(rec > 0 && pay > 0);
        },
        {
            message: "Customer cannot have both receivable and payable amounts simultaneously",
            path: ["receivableAmount"],
        }
    );

export const updateCustomerSchema = customerRegisterSchema;