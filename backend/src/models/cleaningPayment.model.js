import mongoose from "mongoose";
import { PAYMENT_MODES } from "../validations/constants.js";

/**
 * Money paid to a cleaning team. It may be less than what is due (the rest stays payable)
 * or more (the excess is an advance against future work). Each payment debits the account
 * and owns one Debit transaction in the cash book.
 */
const cleaningPaymentSchema = new mongoose.Schema(
    {
        teamId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CleaningTeam",
            required: [true, "Cleaning team is required."],
            index: true,
        },

        date: {
            type: Date,
            required: [true, "Payment date is required."],
            index: true,
        },

        amount: {
            type: Number,
            required: [true, "Payment amount is required."],
            min: [0.01, "Payment amount must be greater than zero."],
        },

        paymentMode: {
            type: String,
            required: [true, "Payment mode is required."],
            enum: {
                values: PAYMENT_MODES,
                message: "'{VALUE}' is not a valid payment mode. Choose Cash, Online, or Cheque.",
            },
        },

        // Team member who took the money
        receivedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: [true, "Received by is required."],
        },

        // Name at the time of payment, so the record still reads correctly if the employee changes
        receivedByName: {
            type: String,
            trim: true,
            default: "",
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
    {
        timestamps: true,
    }
);

cleaningPaymentSchema.index({ teamId: 1, date: 1 });

const CleaningPayment = mongoose.models.CleaningPayment || mongoose.model("CleaningPayment", cleaningPaymentSchema);

export default CleaningPayment;
