import mongoose from "mongoose";

/**
 * A team of Cleaner employees that cleans scrap material. The team is paid as a whole
 * (never per person): work entries add to what we owe the team, payments reduce it.
 * The balance is derived from those two collections (see controllers/scrapCleaning.controller.js).
 */
const cleaningTeamSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Team name is required."],
            trim: true,
            minlength: [2, "Team name must be at least 2 characters long."],
            maxlength: [50, "Team name cannot exceed 50 characters."],
        },

        members: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Employee",
            },
        ],

        remark: {
            type: String,
            trim: true,
            maxlength: [250, "Remark cannot exceed 250 characters."],
            default: "",
        },

        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },

        isDelete: {
            type: Boolean,
            default: false,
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

cleaningTeamSchema.index({ members: 1 });

const CleaningTeam = mongoose.models.CleaningTeam || mongoose.model("CleaningTeam", cleaningTeamSchema);

export default CleaningTeam;
