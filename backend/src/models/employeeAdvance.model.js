import mongoose from "mongoose";
import { PAYMENT_MODES } from "../validations/constants.js";

/**
 * Money the company hands an employee ahead of salary (at registration or any time later), and money the
 * employee pays back.
 * GIVEN:     account balance −= amount, account receivable += amount, employee.advancedAmount += amount,
 *            and one Debit cash-book transaction (source "ADVANCE").
 * RECEIVED:  the opposite, with a Credit cash-book transaction.
 * Payroll can also recover the advance from salary (see payment.controller).
 */
const employeeAdvanceSchema = new mongoose.Schema(
    {
        empId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: [true, "Employee reference ID is required."],
            index: true,
        },

        date: {
            type: Date,
            required: [true, "Advance date is required."],
            index: true,
        },

        // GIVEN: company lent money to the employee. RECEIVED: the employee paid some of it back.
        type: {
            type: String,
            enum: { values: ["GIVEN", "RECEIVED"], message: "'{VALUE}' is not a valid advance type." },
            default: "GIVEN",
            index: true,
        },

        amount: {
            type: Number,
            required: [true, "Advance amount is required."],
            min: [0.01, "Advance amount must be greater than zero."],
        },

        paymentMode: {
            type: String,
            required: [true, "Payment mode is required."],
            enum: {
                values: PAYMENT_MODES,
                message: "'{VALUE}' is not a valid payment mode. Choose Cash, Online, or Cheque.",
            },
            default: "Cash",
        },

        remark: {
            type: String,
            trim: true,
            maxlength: [250, "Remark cannot exceed 250 characters."],
            default: "",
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
    { timestamps: true }
);

employeeAdvanceSchema.index({ date: -1, createdAt: -1 });

const EmployeeAdvance = mongoose.models.EmployeeAdvance || mongoose.model("EmployeeAdvance", employeeAdvanceSchema);

export default EmployeeAdvance;
