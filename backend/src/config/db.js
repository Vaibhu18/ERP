import dns from "node:dns";
import mongoose from "mongoose";
import ENV from "./env.js";

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(ENV.MONGO_URI);
    console.log(`Database connected successfully: ${conn.connection.host}`);
  } catch (error) {
    console.log("Database connection error: ", error.message);
    process.exit(1);
  }
};

export default connectDB;
