import mongoose from "mongoose";
import { BILL_TYPES } from "../validations/constants.js";

const TRANSACTION_MODES = ["Cash", "Online", "Cheque"];

const purchaseItemSchema = new mongoose.Schema(
    {
        productName: {
            type: String,
            required: [true, "Product name is required."],
            trim: true,
        },
        amount: {
            type: Number,
            required: [true, "Amount is required."],
            min: [0, "Amount cannot be negative."],
            default: 0
        },
        rate: {
            type: Number,
            required: [true, "Rate per item/unit is required."],
            min: [0, "Rate cannot be negative."],
            default: 0
        },
        cgst: {
            type: Number,
            min: [0, "CGST cannot be negative."],
            max: [100, "CGST cannot be greater than 100."],
        },

        sgst: {
            type: Number,
            min: [0, "SGST cannot be negative."],
            max: [100, "SGST cannot be greater than 100."],
        },
        subTotal: {
            type: Number,
            min: [0, "Subtotal cannot be negative."],
            default: 0
        },
        total: {
            type: Number,
            min: [0, "Product item total cannot be negative."],
            default: 0
        }
    }, { _id: true });


const purchaseSchema = new mongoose.Schema(
    {
        // Purchase bill number, e.g. "SEPB001" (see services/documentNumber.service.js)
        billNo: {
            type: String,
            trim: true,
        },

        date: {
            type: Date,
            required: [true, "Purchase date is required."],
            default: Date.now,
            index: true,
        },

        custId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: [true, "Customer reference ID is required."],
            index: true,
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

        products: {
            type: [purchaseItemSchema],
            validate: {
                validator: function (v) {
                    return Array.isArray(v) && v.length > 0;
                },
                message: "A purchase bill must contain at least one product.",
            },
        },

        discount: {
            type: Number,
            required: [true, "Discount amount is required."],
            min: [0, "Discount amount cannot be negative."],
            default: 0
        },

        totalAmount: {
            type: Number,
            min: [0, "Total amount cannot be negative."],
            default: 0
        },

        // Fully settled when the bill was recorded (kept for older bills; use the ledger summary for status)
        isPaid: {
            type: Boolean,
            default: false,
            index: true,
        },

        // Amount paid on the purchase bill itself (0 = fully on credit; more than the bill = advance)
        paidAmount: {
            type: Number,
            min: [0, "Paid amount cannot be negative."],
            default: 0,
        },

        // Party-ledger posting of this bill (bill-wise settlement); null for bills recorded before the ledger
        ledgerEntryId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "LedgerEntry",
            default: null,
            index: true,
        },

        transactionMode: {
            type: String,
            required: [
                function () {
                    return Number(this.paidAmount) > 0 || (this.isPaid === true && !this.ledgerEntryId);
                },
                "Transaction mode is required.",
            ],
            enum: {
                values: TRANSACTION_MODES,
                message:
                    "'{VALUE}' is not a valid transaction mode. Choose Cash, Online, or Cheque.",
            },
        },

        remark: {
            type: String,
            trim: true,
            maxlength: [250, "Remark cannot exceed 250 characters."],
            default: "",
        },

        settlement: {
            customerReceivableChange: { type: Number, default: 0 },
            customerPayableChange: { type: Number, default: 0 },
            accountBalanceChange: { type: Number, default: 0 },
            accountReceivableChange: { type: Number, default: 0 },
            accountPayableChange: { type: Number, default: 0 },
            transactionId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Transaction",
                default: null,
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

purchaseItemSchema.pre("validate", function () {
    const subTotal = Number(((Number(this.amount) || 0) * (Number(this.rate) || 0)).toFixed(2));
    this.subTotal = subTotal;
    const cgstRate = Number(this.cgst) || 0;
    const sgstRate = Number(this.sgst) || 0;
    const cgstAmount = (subTotal * cgstRate) / 100;
    const sgstAmount = (subTotal * sgstRate) / 100;
    this.total = Number((subTotal + cgstAmount + sgstAmount).toFixed(2));
});

purchaseSchema.pre("validate", function () {
    if (!Array.isArray(this.products) || this.products.length === 0) {
        this.totalAmount = 0;
        return;
    }

    const productTotal = this.products.reduce((sum, item) => {
        const itemAmount = Number(item.amount) || 0;
        const itemRate = Number(item.rate) || 0;
        const itemCgst = Number(item.cgst) || 0;
        const itemSgst = Number(item.sgst) || 0;
        const subTotal = Number((itemAmount * itemRate).toFixed(2));
        const cgstAmount = (subTotal * itemCgst) / 100;
        const sgstAmount = (subTotal * itemSgst) / 100;
        const itemTotal = Number((subTotal + cgstAmount + sgstAmount).toFixed(2));
        item.subTotal = subTotal;
        item.total = itemTotal;
        return sum + itemTotal;
    }, 0);

    const discount = Number(this.discount) || 0;

    this.totalAmount = Number(Math.max(0, productTotal - discount).toFixed(2));
});

purchaseSchema.index({ custId: 1, date: -1 });
purchaseSchema.index({ date: -1 });

// Unique once assigned (older records get a number from the startup backfill)
purchaseSchema.index({ billNo: 1 }, { unique: true, partialFilterExpression: { billNo: { $type: "string" } } });

const Purchase = mongoose.models.Purchase || mongoose.model("Purchase", purchaseSchema);

export default Purchase;
