import mongoose from "mongoose";

/**
 * Party (customer / supplier) sub-ledger. Every financial document that changes what a party
 * owes posts exactly one entry here:
 *
 *   OPENING   opening / carried-forward balance of the party
 *   SALE      sale bill            effect = +(bill total − amount received on the bill)
 *   PURCHASE  purchase bill        effect = −(bill total − amount paid on the bill)
 *   RECEIPT   party pays company   effect = −amount
 *   PAYMENT   company pays party   effect = +amount
 *
 * Sign convention: positive = party owes the company (receivable),
 *                  negative = company owes the party (payable).
 *
 * Bill-wise settlement: `outstanding` is the part of this entry that is still open. When an entry
 * is posted it first settles the party's oldest open entries of the opposite sign (FIFO) and
 * records them in `allocations`. An entry that another (later) entry has allocated against is
 * "settled" and cannot be edited or deleted until that later entry is removed.
 */

const DOC_TYPES = ["OPENING", "SALE", "PURCHASE", "RECEIPT", "PAYMENT"];

const allocationSchema = new mongoose.Schema(
    {
        entryId: { type: mongoose.Schema.Types.ObjectId, ref: "LedgerEntry", required: true },
        docType: { type: String, enum: DOC_TYPES, required: true },
        docId: { type: mongoose.Schema.Types.ObjectId, default: null },
        docNo: { type: String, default: "" },
        amount: { type: Number, required: true, min: 0 },
    },
    { _id: false }
);

const ledgerEntrySchema = new mongoose.Schema(
    {
        custId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: [true, "Party reference is required."],
            index: true,
        },

        date: {
            type: Date,
            required: [true, "Entry date is required."],
            index: true,
        },

        docType: {
            type: String,
            required: true,
            enum: { values: DOC_TYPES, message: "'{VALUE}' is not a valid ledger document type." },
        },

        // Sell / Purchase / Transaction id; the customer id for OPENING
        docId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },

        // Short human reference shown in messages, e.g. "76AA9256"
        docNo: { type: String, default: "" },

        // Gross document amount (bill total or payment amount), always ≥ 0
        amount: { type: Number, required: true, min: 0, default: 0 },

        // Cash settled on the bill itself (bills only)
        paidAmount: { type: Number, min: 0, default: 0 },

        // Signed change to the party balance
        effect: { type: Number, required: true, default: 0 },

        // Party balance just before / after this entry was posted (signed)
        balanceBefore: { type: Number, default: 0 },
        balanceAfter: { type: Number, default: 0 },

        // Signed amount of this entry that is still open (same sign as effect, or 0)
        outstanding: { type: Number, default: 0, index: true },

        // Earlier entries this entry settled when it was posted
        allocations: { type: [allocationSchema], default: [] },

        note: { type: String, trim: true, maxlength: 250, default: "" },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Created by user ID is required."],
        },
    },
    { timestamps: true }
);

ledgerEntrySchema.index({ custId: 1, date: 1, createdAt: 1 });
ledgerEntrySchema.index({ "allocations.entryId": 1 });
ledgerEntrySchema.index({ docType: 1, docId: 1 });

export const LEDGER_DOC_TYPES = DOC_TYPES;

const LedgerEntry = mongoose.models.LedgerEntry || mongoose.model("LedgerEntry", ledgerEntrySchema);

export default LedgerEntry;
