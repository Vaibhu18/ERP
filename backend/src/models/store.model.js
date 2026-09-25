import mongoose from "mongoose";

const storeSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: [true, "Product is required."],
            unique: true,
            index: true,
        },

        unit: {
            type: String,
            enum: {
                values: ["QTY", "WEIGHT"],
                message: "'{VALUE}' is not a valid unit. Choose QTY or WEIGHT.",
            },
            required: [true, "Product unit is required."],
        },

        availableStock: {
            type: Number,
            required: [true, "Available Stock is required."],
            min: [0, "Available stock cannot be negative."],
            default: 0,
        },

        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Updated by user ID is required."],
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

const Store = mongoose.models.Store || mongoose.model("Store", storeSchema);

export default Store;