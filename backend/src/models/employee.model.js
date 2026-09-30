import mongoose from "mongoose";
import { EMPLOYEE_TYPES, GENDERS, LANGUAGES, QUALIFICATIONS } from "../validations/constants.js";

const employeeSchema = new mongoose.Schema(
    {
        // Employee ID, e.g. "SEEMP001" (see services/documentNumber.service.js)
        employeeCode: {
            type: String,
            trim: true,
        },

        name: {
            type: String,
            required: [true, "Name is required."],
            trim: true,
            minlength: [3, "Name must be at least 3 characters long."],
            maxlength: [50, "Name cannot exceed 50 characters."],
        },

        contact: {
            type: String,
            required: [true, "Contact number is required."],
            trim: true,
            match: [
                /^[0-9]{10}$/,
                "Please enter a valid 10-digit mobile number.",
            ],
        },

        adharNo: {
            type: String,
            required: [true, "Aadhaar number is required."],
            trim: true,
            match: [/^\d{12}$/, "Aadhaar must be exactly 12 numeric digits."],
        },

        panNo: {
            type: String,
            required: [true, "PAN number is required."],
            trim: true,
            uppercase: true,
            match: [/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Invalid PAN number format."],
        },

        gender: {
            type: String,
            required: [true, "Gender is required."],
            enum: {
                values: GENDERS,
                message: "'{VALUE}' is not a valid gender.",
            },
        },

        qualification: {
            type: String,
            required: [true, "Qualification is required."],
            enum: {
                values: QUALIFICATIONS,
                message: "'{VALUE}' is not a valid qualification.",
            },
        },

        nationality: {
            type: String,
            trim: true,
            default: "Indian",
            maxlength: [50, "Nationality cannot exceed 50 characters."],
        },

        language: {
            type: String,
            required: [true, "Languages known is required."],
            enum: {
                values: LANGUAGES,
                message: "'{VALUE}' is not a valid language.",
            },
        },

        employeeType: {
            type: String,
            required: [true, "Employee type is required."],
            enum: {
                values: EMPLOYEE_TYPES,
                message: "'{VALUE}' is not a valid employee type.",
            },
        },

        perDay: {
            type: Number,
            required: [function () { return this.employeeType === "Worker" }, "Per day wage is required when employee type is worker."],
            min: [0, "Per day wage cannot be negative"],
            default: 0
        },

        contactAddress: {
            type: String,
            required: [true, "Contact address is required."],
            trim: true,
            minlength: [3, "Contact address must be at least 3 characters long."],
            maxlength: [150, "Contact address cannot exceed 150 characters."],
        },

        permanentAddress: {
            type: String,
            required: [true, "Permanent address is required."],
            trim: true,
            minlength: [3, "Permanent address must be at least 3 characters long."],
            maxlength: [150, "Permanent address cannot exceed 150 characters."],
        },

        advancedAmount: {
            type: Number,
            min: [0, "Advanced amount cannot be negative."],
            default: 0,
        },

        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },

        isDelete: {
            type: Boolean,
            default: false,
            index: true,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Created by user ID is required."],
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

employeeSchema.index(
    { adharNo: 1 },
    { unique: true, partialFilterExpression: { isDelete: false } }
);
employeeSchema.index(
    { panNo: 1 },
    { unique: true, partialFilterExpression: { isDelete: false } }
);
employeeSchema.index(
    { contact: 1 },
    { unique: true, partialFilterExpression: { isDelete: false } }
);
employeeSchema.index({ isActive: 1, isDelete: 1 });

// Unique once assigned (older records get a number from the startup backfill)
employeeSchema.index({ employeeCode: 1 }, { unique: true, partialFilterExpression: { employeeCode: { $type: "string" } } });

const Employee =
    mongoose.models.Employee || mongoose.model("Employee", employeeSchema);

export default Employee;
