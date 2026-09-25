import { z } from "zod";
import { addressSchema, decimalNumberSchema, enumSchema, nameSchema, numberSchema, sanitize } from "./common.validation.js";
import { EMPLOYEE_TYPES, GENDERS, LANGUAGES, QUALIFICATIONS } from "./constants.js";

const commonFields = {
    name: nameSchema("Employee name"),
    contact: numberSchema("Mobile number", 10),
    adharNo: numberSchema("Aadhaar card number", 12),
    panNo: sanitize(z
        .string({ error: "PAN card number is required" })
        .regex(/^[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}$/, "Please enter a valid PAN card number")
        .transform((val) => val.toUpperCase())),
    gender: enumSchema("Gender", GENDERS),
    qualification: enumSchema("Qualification", QUALIFICATIONS),
    nationality: enumSchema("Nationality", ["Indian"]),
    language: enumSchema("Language", LANGUAGES),
    advancedAmount: decimalNumberSchema("Advanced Amount", 7, 2),
    contactAddress: addressSchema("Contact Address"),
    permanentAddress: addressSchema("Permanent Address")
};

const employeeUnionSchema = z.discriminatedUnion("employeeType", [
    z.object({
        employeeType: z.literal("Worker"),
        perDay: decimalNumberSchema("Per Day", 7, 2),
        ...commonFields
    }),

    z.object({
        employeeType: z.literal("Cleaner"),
        ...commonFields
    })
]);

export const employeeRegisterSchema = z
    .object({
        employeeType: enumSchema("Employee Type", EMPLOYEE_TYPES)
    })
    .passthrough()
    .pipe(employeeUnionSchema);

export const updateEmployeeSchema = employeeRegisterSchema;