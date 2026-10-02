import mongoose from "mongoose";

const customerSchema = new mongoose.Schema(
    {
        // Customer / supplier ID, e.g. "SECUS001" (see services/documentNumber.service.js)
        customerCode: {
            type: String,
            trim: true,
        },

        customerType: {
            type: String,
            required: [true, "Customer type is required."],
            enum: {
                values: ["Farmer", "Party"],
                message:
                    "'{VALUE}' is not a valid customer type. Choose Farmer or Party.",
            },
            index: true,
        },

        farmerName: {
            type: String,
            trim: true,
            required: [
                function () {
                    return this.customerType === "Farmer";
                },
                "Farmer name is required.",
            ],
            minlength: [3, "Name must be at least 3 characters long."],
            maxlength: [70, "Name cannot exceed 70 characters."],
        },

        companyName: {
            type: String,
            trim: true,
            required: [
                function () {
                    return this.customerType === "Party";
                },
                "Company name is required.",
            ],
            minlength: [2, "Company name must be at least 2 characters long."],
            maxlength: [100, "Company name cannot exceed 100 characters."],
        },

        ownerName: {
            type: String,
            trim: true,
            required: [
                function () {
                    return this.customerType === "Party";
                },
                "Owner / Contact person name is required.",
            ],
            minlength: [3, "Owner name must be at least 3 characters long."],
            maxlength: [70, "Owner name cannot exceed 70 characters."],
        },

        gstin: {
            type: String,
            required: [
                function () {
                    return this.customerType === "Party";
                },
                "GSTIN is required.",
            ],
        },

        contact: {
            type: String,
            required: [true, "Contact number is required."],
            trim: true,
            match: [
                /^[0-9]{10}$/,
                "Please enter a valid 10-digit mobile number.",
            ],
        },

        // Optional: bills are emailed here when set
        email: {
            type: String,
            trim: true,
            lowercase: true,
            maxlength: [100, "Email cannot exceed 100 characters."],
            validate: {
                validator: (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
                message: "Please enter a valid email address.",
            },
        },

        address: {
            type: String,
            required: [true, "Address is required."],
            trim: true,
            minlength: [3, "Address must be at least 3 characters long."],
            maxlength: [200, "Address cannot exceed 200 characters."],
        },

        receivableAmount: {
            type: Number,
            min: [0, "Receivable amount cannot be negative."],
            default: 0,
        },
 
        payableAmount: {
            type: Number,
            min: [0, "Payable amount cannot be negative."],
            default: 0,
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

customerSchema.index({ contact: 1 }, { unique: true, partialFilterExpression: { isDelete: false } });
customerSchema.index(
    { gstin: 1 },
    {
        unique: true,
        partialFilterExpression: {
            isDelete: false,
            customerType: "Party",
        },
    }
);
// Unique once assigned (older records get a number from the startup backfill)
customerSchema.index({ customerCode: 1 }, { unique: true, partialFilterExpression: { customerCode: { $type: "string" } } });

const Customer = mongoose.models.Customer || mongoose.model("Customer", customerSchema);

export default Customer;
