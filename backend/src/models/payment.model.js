import mongoose from "mongoose";

const PAYMENT_MODES = ["Cash", "Online", "Cheque"];

const paymentSchema = new mongoose.Schema(
    {
        date: {
            type: Date,
            required: [true, "Payment date is required."],
            default: Date.now,
            index: true,
        },

        paymentMonth: {
            type: String,
            required: [true, "Payment month is required."],
            match: [
                /^\d{4}-(0[1-9]|1[0-2])$/,
                "Payment month must follow the YYYY-MM format.",
            ],
            index: true,
        },

        empId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: [true, "Employee reference ID is required."],
            index: true,
        },

        totalPayableDays: {
            type: Number,
            required: [true, "Total payable days are required."],
            min: [0, "Total payable days cannot be negative."],
            default: 0
        },

        perDay: {
            type: Number,
            required: [true, "Per day salary rate is required."],
            min: [0, "Per day salary rate cannot be negative."],
            default: 0
        },

        // Attendance breakdown behind totalPayableDays (snapshot at payment time, for the salary slip)
        fullDays: {
            type: Number,
            min: [0, "Full days cannot be negative."],
        },

        halfDays: {
            type: Number,
            min: [0, "Half days cannot be negative."],
        },

        grossSalary: {
            type: Number,
            min: [0, "Gross salary cannot be negative."],
        },

        advancedAmount: {
            type: Number,
            min: [0, "Advanced amount cannot be negative."],
            default: 0
        },

        // Employee's outstanding advance before this deduction (closing = this - advancedAmount)
        advanceBalanceBefore: {
            type: Number,
            min: [0, "Advance balance cannot be negative."],
        },

        netPayableAmount: {
            type: Number,
            required: [true, "Net payable amount is required."],
            min: [0, "Net payable amount cannot be negative."],
            default: 0
        },

        paymentMode: {
            type: String,
            required: [true, "Payment mode is required."],
            enum: {
                values: PAYMENT_MODES,
                message:
                    "'{VALUE}' is not a valid payment mode. Choose Cash, Online, or Cheque.",
            },
        },

        transactionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Transaction",
            default: null,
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

paymentSchema.index({ empId: 1, paymentMonth: 1 }, { unique: true });
const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

export default Payment;
