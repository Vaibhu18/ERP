import dns from "node:dns";
import mongoose from "mongoose";
import ENV from "./env.js";
import { backfillDocumentNumbers } from "../services/documentNumber.service.js";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

const connectDB = async () => {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(ENV.MONGO_URI).then((mongooseInstance) => {
      console.log(`Database connected successfully: ${mongooseInstance.connection.host}`);
      // Older bills, customers and employees get sequential numbers (no-op once all are numbered)
      return backfillDocumentNumbers()
        .catch((error) => console.error("Document number backfill failed:", error?.message || error))
        .then(() => mongooseInstance);
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    console.error("Database connection error:", error.message);
    throw error;
  }

  return cached.conn;
};

export default connectDB;
