import mongoose from "mongoose";

const PRODUCT_UNITS = ["QTY", "WEIGHT"];

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Product name is required."],
            trim: true,
        },

        unit: {
            type: String,
            enum: PRODUCT_UNITS,
            required: [true, "Product unit is required."],
        },

        isActive: {
            type: Boolean,
            default: true,
        },

        isDelete: {
            type: Boolean,
            default: false,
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

productSchema.index(
    { name: 1 },
    { unique: true, partialFilterExpression: { isDelete: false } }
);

const Product = mongoose.models.Product || mongoose.model("Product", productSchema);

export default Product;