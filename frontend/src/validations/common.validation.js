import { z } from "zod";

export const sanitize = (schema) =>
    z.preprocess((val) => {
        if (val === undefined || val === null) return val;
        if (typeof val === "number") return String(val);
        if (typeof val !== "string") return "";
        return val.trim();
    }, schema);

export const sanitizeNumber = (schema) =>
    z.preprocess((val) => {
        if (val === "" || val === null || val === undefined || (typeof val === "number" && isNaN(val))) return undefined;

        if (typeof val === "string") {
            const trimmed = val.trim();
            if (trimmed === "") return undefined;

            const parsed = Number(trimmed);
            return isNaN(parsed) ? NaN : parsed;
        }

        if (typeof val === "number") return val;

        return NaN;
    }, schema);

export const nameSchema = (fieldName = "Name") => sanitize(
    z.string({ error: `${fieldName} is required` })
        .min(2, `${fieldName} must be at least 2 characters long`)
        .max(30, `${fieldName} must be at most 30 characters long`)
        .regex(/^[a-zA-Z\s]+$/, `${fieldName} can only contain letters and spaces.`)
);

export const emailSchema = sanitize(
    z.string({ error: "Email is required" })
        .min(1, "Email is required")
        .toLowerCase()
        .email("Invalid email address")
)

/** Optional email: empty is allowed (and clears the field), anything else must be a valid address. */
export const optionalEmailSchema = z.preprocess(
    (val) => (typeof val === "string" ? val.trim() : val),
    z.union([z.literal(""), z.string().toLowerCase().email("Invalid email address")]).optional()
);

export const numberSchema = (fieldName = "Field", length = 10) => sanitize(
    z.string({ error: `${fieldName} is required` })
        .regex(
            new RegExp(`^[0-9]{${length}}$`),
            `Please enter a valid ${length}-digit ${fieldName.toLowerCase()}`
        )
)

export const enumSchema = (fieldName = "Field", values) => sanitize(
    z.enum(values, {
        error: (issue) => {
            if (issue.input === undefined || issue.input === null || issue.input === "") {
                return `${fieldName} is required`;
            }

            return `Invalid ${fieldName.toLowerCase()} selection`;
        },
    })
);

export const decimalNumberSchema = (fieldName = "Field", precision = 10, scale = 2, min = 0) => sanitizeNumber(
    z.number({
        error: (issue) => {
            if (issue.input === undefined || issue.input === null || issue.input === "") {
                return `${fieldName} is required`;
            }

            return `Invalid ${fieldName.toLowerCase()}`;
        },
    })
        .finite(`Invalid ${fieldName.toLowerCase()}`)
        .refine((val) => min === null || min === undefined || val >= min, {
            message: `${fieldName} cannot be negative`,
        })
        .refine((val) => {
            const parts = val.toString().split(".");
            const decimalDigits = parts[1] ? parts[1].length : 0;
            return decimalDigits <= scale;
        }, `${fieldName} can have at most ${scale} decimal places`)
        .refine((val) => {
            const parts = val.toString().replace("-", "").split(".");
            const integerDigits = parts[0].length;
            return integerDigits <= precision - scale;
        }, `${fieldName} cannot exceed ${precision - scale} digits before decimal point`)
);

export const addressSchema = (fieldName = "Address") => sanitize(
    z.string({ error: `${fieldName} is required` })
        .min(3, `${fieldName} must be at least 3 characters long`)
        .max(150, `${fieldName} must be at most 150 characters long`)
)

export const objectIdSchema = (fieldName = "ID") =>
    sanitize(
        z
            .string({
                error: `${fieldName} is required.`,
            })
            .min(1, `${fieldName} is required.`)
            .regex(
                /^[0-9a-fA-F]{24}$/,
                `Invalid ${fieldName.toLowerCase()}`
            )
    );

export const pastOrTodayDateSchema = (fieldName = "Date") =>
    z.string({ error: `${fieldName} is required`, })
        .min(1, `${fieldName} is required`)
        .regex(/^\d{4}-\d{2}-\d{2}$/, `${fieldName} must be in YYYY-MM-DD format`)
        .refine((val) => {
            const [y, m, d] = val.split("-").map(Number);
            const dateObj = new Date(Date.UTC(y, m - 1, d));
            return (
                dateObj.getUTCFullYear() === y &&
                dateObj.getUTCMonth() === m - 1 &&
                dateObj.getUTCDate() === d
            );
        }, `Invalid ${fieldName.toLowerCase()}`)
        .refine(
            (val) => {
                const today = new Date();
                const year = today.getFullYear();
                const month = String(today.getMonth() + 1).padStart(2, '0');
                const day = String(today.getDate()).padStart(2, '0');
                const localToday = `${year}-${month}-${day}`;

                return val <= localToday;
            },
            `${fieldName} cannot be in the future`
        );

export const booleanSchema = (fieldName = "Field") =>
    z.boolean({
        error: (issue) => {
            if (issue.input === undefined || issue.input === null) {
                return `${fieldName} is required`;
            }

            return `Invalid ${fieldName}`;
        },
    });