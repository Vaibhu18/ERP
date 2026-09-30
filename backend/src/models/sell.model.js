import mongoose from "mongoose";

const TRANSACTION_MODES = ["Cash", "Online", "Cheque"];
const PRODUCT_UNITS = ["QTY", "WEIGHT"];

const sellItemSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: [true, "Product is required."],
        },

        unit: {
            type: String,
            required: [true, "Product unit is required."],
            enum: {
                values: PRODUCT_UNITS,
                message:
                    "'{VALUE}' is not a valid product unit. Choose QTY or WEIGHT.",
            },
        },

        quantity: {
            type: Number,
            required: [true, "Quantity is required."],
            min: [0, "Quantity cannot be negative."],
            default: 0,
        },

        weight: {
            type: Number,
            required: [true, "Weight is required."],
            min: [0, "Weight cannot be negative."],
            default: 0,
        },

        rate: {
            type: Number,
            required: [true, "Rate per item/unit is required."],
            min: [0, "Rate cannot be negative."],
            default: 0,
        },

        total: {
            type: Number,
            min: [0, "Product item total cannot be negative."],
            default: 0,
        },
    },
    { _id: true }
);

const sellSchema = new mongoose.Schema(
    {
        // Sale bill number, e.g. "SESB001" (see services/documentNumber.service.js)
        billNo: {
            type: String,
            trim: true,
        },

        date: {
            type: Date,
            required: [true, "Sale date is required."],
            default: Date.now,
            index: true,
        },

        custId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: [true, "Customer reference ID is required."],
            index: true,
        },

        products: {
            type: [sellItemSchema],
            validate: {
                validator: function (v) {
                    return Array.isArray(v) && v.length > 0;
                },
                message: "A sale bill must contain at least one product.",
            },
        },

        discount: {
            type: Number,
            required: [true, "Discount amount is required."],
            min: [0, "Discount amount cannot be negative."],
            default: 0,
        },

        totalAmount: {
            type: Number,
            min: [0, "Total amount cannot be negative."],
            default: 0,
        },

        isPaid: {
            type: Boolean,
            default: false,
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

        // Amount received on the sale bill itself (0 = fully on credit; more than the bill = advance)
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

sellItemSchema.pre("validate", function () {
    const quantity = Number(this.quantity) || 0;
    const weight = Number(this.weight) || 0;
    const rate = Number(this.rate) || 0;

    if (this.unit === "QTY") {
        this.total = quantity * rate;
    } else if (this.unit === "WEIGHT") {
        this.total = weight * rate;
    }
});

sellSchema.pre("validate", function () {
    if (!Array.isArray(this.products) || this.products.length === 0) {
        this.totalAmount = 0;
        return;
    }

    const productTotal = this.products.reduce(
        (sum, item) => sum + (Number(item.total) || 0),
        0
    );

    const discount = Number(this.discount) || 0;

    this.totalAmount = Math.max(0, productTotal - discount);
});

sellSchema.index({ custId: 1, date: -1 });
sellSchema.index({ date: -1 });

// Unique once assigned (older records get a number from the startup backfill)
sellSchema.index({ billNo: 1 }, { unique: true, partialFilterExpression: { billNo: { $type: "string" } } });

const Sell = mongoose.models.Sell || mongoose.model("Sell", sellSchema);

export default Sell;