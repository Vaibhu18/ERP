import { z } from "zod";
import { emailSchema, nameSchema, sanitize } from "./common.validation.js";

export const registerSchema = z.object({
    name: nameSchema("Name"),
    email: emailSchema,
    password: sanitize(
        z.string({ error: "Password is required" })
            .min(6, "Password must be at least 6 characters long")
            .max(18, "Password must be at most 18 characters long")
            .regex(/[a-z]/, "Password must contain at least one lowercase letter")
            .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
            .regex(/[0-9]/, "Password must contain at least one number")
            .regex(/[^a-zA-Z0-9]/, "Password must contain at least one special character")
    ),
    confirmPassword: sanitize(
        z.string({ error: "Confirm password is required" })
    )
}).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
});


export const loginSchema = z.object({
    email: sanitize(
        z.string({ error: "Email is required" })
            .min(1, "Email is required")
            .toLowerCase()
            .email("Invalid Credentials")),
    password: sanitize(
        z.string({ error: "Password is required" })
            .min(1, "Password is required")
            .min(6, "Invalid Credentials")
            .max(18, "Invalid Credentials")
            .regex(/[a-z]/, "Invalid Credentials")
            .regex(/[A-Z]/, "Invalid Credentials")
            .regex(/[0-9]/, "Invalid Credentials")
            .regex(/[^a-zA-Z0-9]/, "Invalid Credentials"))
});
