import mongoose from "mongoose";

// Standalone MongoDB (no replica set) cannot run multi-document transactions
const isTransactionUnsupported = (error) =>
    error?.code === 20 ||
    error?.codeName === "IllegalOperation" ||
    /Transaction numbers are only allowed/i.test(error?.message || "");

/**
 * Runs `work(session)` inside a MongoDB transaction so a bill, its stock movement, cash entry,
 * ledger posting and balance updates are committed together or not at all.
 * Falls back to running without a session on a standalone server (local development).
 */
export const withTransaction = async (work) => {
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await work(session);
        });
        return result;
    } catch (error) {
        if (isTransactionUnsupported(error)) {
            return work(null);
        }
        throw error;
    } finally {
        await session.endSession();
    }
};

/** Error with an HTTP status and machine code, thrown inside business logic and mapped by controllers. */
export class HttpError extends Error {
    constructor(status, code, message, details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }
}
