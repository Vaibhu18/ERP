import dns from "node:dns";
import mongoose from "mongoose";
import ENV from "./env.js";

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
      return mongooseInstance;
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
