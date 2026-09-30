import mongoose from "mongoose";

/**
 * Running sequence per document series (e.g. "SALE_BILL" → 42).
 * Incremented atomically with $inc, so concurrent requests never get the same number.
 */
const counterSchema = new mongoose.Schema(
    {
        _id: { type: String, required: true },
        seq: { type: Number, required: true, default: 0 },
    },
    { versionKey: false, timestamps: true }
);

const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);

export default Counter;
