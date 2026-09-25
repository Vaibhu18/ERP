import mongoose from "mongoose";

const accountSchema = new mongoose.Schema(
    {
        balance: {
            type: Number,
            required: [true, "Account balance is required."],
            default: 0
        },

        receivableAmount: {
            type: Number,
            min: [0, "Receivable amount cannot be negative."],
            default: 0
        },

        payableAmount: {
            type: Number,
            min: [0, "Payable amount cannot be negative."],
            default: 0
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

const Account = mongoose.models.Account || mongoose.model("Account", accountSchema);

export default Account;
