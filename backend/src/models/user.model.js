import mongoose from "mongoose";
import { hashPassword, validatePassword } from "../utils/bcrypt.js";

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "Name is required"],
        trim: true,
        minlength: [2, "Name must be at least 2 characters long."],
        maxlength: [50, "Name cannot exceed 50 characters."],
    },

    googleId: {
        type: String,
        unique: true,
        sparse: true,
        trim: true,
    },

    email: {
        type: String,
        required: [true, "Email is required."],
        unique: true,
        trim: true,
        lowercase: true,
        match: [
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
            "Please enter a valid email address.",
        ],
        index: true,
    },

    provider: {
        type: String,
        enum: {
            values: ["CREDENTIALS", "GOOGLE"],
            message: "'{VALUE}' is not a valid auth provider.",
        },
        default: "CREDENTIALS",
    },

    profilePicture: {
        type: String,
        default: "",
        trim: true,
    },

    password: {
        type: String,
        select: false,
    },

    role: {
        type: String,
        enum: {
            values: ["ADMIN", "EMPLOYEE"],
            message: "'{VALUE}' is not a valid role.",
        },
        default: "EMPLOYEE",
        index: true,
    },

    isActive: {
        type: Boolean,
        default: true,
        index: true,
    },

    refreshToken: {
        type: String,
        select: false
    }

}, {
    timestamps: true
})


userSchema.pre("save", async function () {
    if (!this.isModified("password") || !this.password) {
        return;
    }
    this.password = await hashPassword(this.password);
});

userSchema.methods.comparePassword = async function (password) {
    return validatePassword(password, this.password);
};

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;