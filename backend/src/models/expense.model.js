import mongoose from "mongoose";
import { BILL_TYPES, EXPENSE_CATEGORIES, PAYMENT_MODES } from "../validations/constants.js";

/**
 * Money spent on running the business (light bill, rent, petrol, ...). Unlike a purchase bill
 * there is no party and no settlement: the whole amount is paid when recorded, so each expense
 * debits the account and owns one Debit transaction in the cash book.
 */

const expenseItemSchema = new mongoose.Schema(
    {
        // What the money was spent on, e.g. "Petrol for tempo MH12AB1234"
        description: {
            type: String,
            required: [true, "Description is required."],
            trim: true,
            maxlength: [100, "Description cannot exceed 100 characters."],
        },
        quantity: {
            type: Number,
            required: [true, "Quantity is required."],
            min: [0, "Quantity cannot be negative."],
            default: 1,
        },
        rate: {
            type: Number,
            required: [true, "Rate is required."],
            min: [0, "Rate cannot be negative."],
            default: 0,
        },
        cgst: {
            type: Number,
            min: [0, "CGST cannot be negative."],
            max: [100, "CGST cannot be greater than 100."],
            default: 0,
        },
        sgst: {
            type: Number,
            min: [0, "SGST cannot be negative."],
            max: [100, "SGST cannot be greater than 100."],
            default: 0,
        },
        // quantity × rate
        subTotal: { type: Number, min: 0, default: 0 },
        cgstAmount: { type: Number, min: 0, default: 0 },
        sgstAmount: { type: Number, min: 0, default: 0 },
        // subTotal + taxes
        total: { type: Number, min: 0, default: 0 },
    },
    { _id: true }
);

const expenseSchema = new mongoose.Schema(
    {
        // Expense number, e.g. "SEEXP001" (see services/documentNumber.service.js)
        expenseNo: {
            type: String,
            trim: true,
        },

        date: {
            type: Date,
            required: [true, "Expense date is required."],
            index: true,
        },

        category: {
            type: String,
            required: [true, "Category is required."],
            enum: {
                values: EXPENSE_CATEGORIES,
                message: "'{VALUE}' is not a valid expense category.",
            },
            index: true,
        },

        // Who was paid, e.g. "MSEB", "HP Petrol Pump" (optional)
        paidTo: {
            type: String,
            trim: true,
            maxlength: [100, "Paid to cannot exceed 100 characters."],
            default: "",
        },

        // Vendor's bill / receipt number (optional)
        billNo: {
            type: String,
            trim: true,
            maxlength: [50, "Bill number cannot exceed 50 characters."],
            default: "",
        },

        billType: {
            type: String,
            required: [true, "Bill type is required."],
            enum: {
                values: BILL_TYPES,
                message: "'{VALUE}' is not a valid bill type. Choose Normal or GST.",
            },
            default: "Normal",
        },

        items: {
            type: [expenseItemSchema],
            validate: {
                validator: (v) => Array.isArray(v) && v.length > 0,
                message: "An expense must contain at least one item.",
            },
        },

        subTotal: { type: Number, min: 0, default: 0 },
        cgstAmount: { type: Number, min: 0, default: 0 },
        sgstAmount: { type: Number, min: 0, default: 0 },

        totalAmount: {
            type: Number,
            min: [0, "Total amount cannot be negative."],
            default: 0,
        },

        paymentMode: {
            type: String,
            required: [true, "Payment mode is required."],
            enum: {
                values: PAYMENT_MODES,
                message: "'{VALUE}' is not a valid payment mode. Choose Cash, Online, or Cheque.",
            },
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

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Totals are always computed here, never trusted from the client; taxes apply only to GST bills
expenseSchema.pre("validate", function () {
    const isGst = this.billType === "GST";
    let subTotal = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;

    for (const item of this.items || []) {
        if (!isGst) {
            item.cgst = 0;
            item.sgst = 0;
        }
        item.subTotal = round2(Number(item.quantity) * Number(item.rate));
        item.cgstAmount = round2((item.subTotal * (Number(item.cgst) || 0)) / 100);
        item.sgstAmount = round2((item.subTotal * (Number(item.sgst) || 0)) / 100);
        item.total = round2(item.subTotal + item.cgstAmount + item.sgstAmount);
        subTotal += item.subTotal;
        cgstAmount += item.cgstAmount;
        sgstAmount += item.sgstAmount;
    }

    this.subTotal = round2(subTotal);
    this.cgstAmount = round2(cgstAmount);
    this.sgstAmount = round2(sgstAmount);
    this.totalAmount = round2(subTotal + cgstAmount + sgstAmount);
});

expenseSchema.index({ date: -1, createdAt: -1 });

// Unique once assigned
expenseSchema.index({ expenseNo: 1 }, { unique: true, partialFilterExpression: { expenseNo: { $type: "string" } } });

const Expense = mongoose.models.Expense || mongoose.model("Expense", expenseSchema);

export default Expense;
