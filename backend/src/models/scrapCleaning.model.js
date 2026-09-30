import mongoose from "mongoose";

/** One batch of cleaned scrap returned by a cleaning team: weight × rate = amount payable to the team. */
const scrapCleaningSchema = new mongoose.Schema(
    {
        teamId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CleaningTeam",
            required: [true, "Cleaning team is required."],
            index: true,
        },

        date: {
            type: Date,
            required: [true, "Date is required."],
            index: true,
        },

        // Cleaned material returned, in kg
        weight: {
            type: Number,
            required: [true, "Weight is required."],
            min: [0.001, "Weight must be greater than zero."],
        },

        // Rate per kg
        rate: {
            type: Number,
            required: [true, "Rate is required."],
            min: [0.01, "Rate must be greater than zero."],
        },

        // weight × rate, rounded to paise
        totalAmount: {
            type: Number,
            required: [true, "Total amount is required."],
            min: [0, "Total amount cannot be negative."],
        },

        remark: {
            type: String,
            trim: true,
            maxlength: [250, "Remark cannot exceed 250 characters."],
            default: "",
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

scrapCleaningSchema.index({ teamId: 1, date: 1 });

const ScrapCleaning = mongoose.models.ScrapCleaning || mongoose.model("ScrapCleaning", scrapCleaningSchema);

export default ScrapCleaning;
