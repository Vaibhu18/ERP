import { z } from "zod";
import { addressSchema, decimalNumberSchema, enumSchema, nameSchema, numberSchema, pastOrTodayDateSchema, sanitize } from "./common.validation.js";
import { EMPLOYEE_TYPES, GENDERS, LANGUAGES, PAYMENT_MODES, QUALIFICATIONS } from "./constants.js";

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

// Advance given to an existing employee (the employee comes from the URL)
export const employeeAdvanceSchema = z.object({
    date: pastOrTodayDateSchema("Advance date"),
    amount: decimalNumberSchema("Advance amount", 10, 2).refine((val) => val > 0, "Advance amount must be greater than zero"),
    paymentMode: enumSchema("Payment mode", PAYMENT_MODES),
    remark: sanitize(z.string().max(250, "Remark must be at most 250 characters long")).optional(),
});