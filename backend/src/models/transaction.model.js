import mongoose from "mongoose";

const TRANSACTION_MODES = ["Cash", "Online", "Cheque"];
const TRANSACTION_TYPES = ["Credit", "Debit"];

const transactionSchema = new mongoose.Schema(
    {
        date: {
            type: Date,
            required: [true, "Transaction date is required."],
            default: Date.now,
            index: true,
        },

        custId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: [
                function () {
                    return !this.empId;
                },
                "Customer reference ID is required when employee is not specified.",
            ],
            index: true,
            default: null,
        },

        empId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            default: null,
            index: true,
        },

        totalAmount: {
            type: Number,
            required: [true, "Total transaction amount is required."],
            min: [0, "Total amount cannot be negative."],
            default: 0
        },

        transactionMode: {
            type: String,
            required: [true, "Transaction mode is required."],
            enum: {
                values: TRANSACTION_MODES,
                message: "'{VALUE}' is not a valid transaction mode. Choose Cash, Online, or Cheque.",
            },
        },

        transactionType: {
            type: String,
            required: [true, "Transaction type is required."],
            enum: {
                values: TRANSACTION_TYPES,
                message: "'{VALUE}' is not a valid transaction type. Choose Credit or Debit.",
            },
            index: true,
        },

        remark: {
            type: String,
            trim: true,
            maxlength: [250, "Remark cannot exceed 250 characters."],
            default: "",
        },

        settlement: {
            customerReceivableChange: {
                type: Number,
                default: 0,
            },
            customerPayableChange: {
                type: Number,
                default: 0,
            },
            accountBalanceChange: {
                type: Number,
                default: 0,
            },
            accountReceivableChange: {
                type: Number,
                default: 0,
            },
            accountPayableChange: {
                type: Number,
                default: 0,
            },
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

const Transaction = mongoose.models.Transaction || mongoose.model("Transaction", transactionSchema);

export default Transaction;
