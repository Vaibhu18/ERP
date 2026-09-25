import mongoose from "mongoose";

const PRODUCT_UNITS = ["QTY", "WEIGHT"];
const PRODUCTION_SHIFTS = ["DAY", "NIGHT"];

const productionSchema = new mongoose.Schema(
    {
        date: {
            type: Date,
            required: [true, "Production date is required."],
            default: Date.now,
            index: true,
        },

        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: [true, "Product is required."],
            index: true,
        },

        unit: {
            type: String,
            enum: {
                values: PRODUCT_UNITS,
                message:
                    "'{VALUE}' is not a valid production unit. Choose QTY or WEIGHT.",
            },
            required: [true, "Product unit is required."],
        },

        quantity: {
            type: Number,
            min: [0, "Production quantity cannot be negative."],
            default: 0,
        },

        weight: {
            type: Number,
            min: [0, "Production weight cannot be negative."],
            default: 0,
        },

        shift: {
            type: String,
            uppercase: true,
            trim: true,
            enum: {
                values: PRODUCTION_SHIFTS,
                message:
                    "'{VALUE}' is not a valid production shift. Choose DAY or NIGHT.",
            },
            required: [true, "Production shift is required."],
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

productionSchema.pre("validate", function () {
    if (this.unit === "QTY") {
        this.weight = 0;
    } else if (this.unit === "WEIGHT") {
        this.quantity = 0;
    }
});

const Production = mongoose.models.Production || mongoose.model("Production", productionSchema);

export default Production;