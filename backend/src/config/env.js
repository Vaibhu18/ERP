import "dotenv/config";

const ENV = Object.freeze({
  COMPANY_NAME: process.env.COMPANY_NAME || "VCODE.DEV",
  // Client company short code used as the prefix of document numbers (SESB001, SEPB001, SEEMP001, SECUS001)
  COMPANY_CODE: String(process.env.COMPANY_CODE || "").toUpperCase().replace(/[^A-Z0-9]/g, ""),
  WEB_NAME: process.env.WEB_NAME || "WEB_NAME",
  PORT: Number(process.env.PORT || 8000),
  NODE_ENV: process.env.NODE_ENV || "development",

  CLIENT_URL_DEV: process.env.CLIENT_URL_DEV || "http://localhost:5173",
  CLIENT_URL_PROD: process.env.CLIENT_URL_PROD || "https://melody-music-player.onrender.com/",
  API_URL: process.env.API_URL || "http://localhost:8000",

  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",

  MONGO_URI: process.env.MONGO_URI || "mongodb://localhost:27017/BaseApp",

  BCRYPT_SALT_ROUNDS: Number(process.env.BCRYPT_SALT_ROUNDS || 10),
  BCRYPT_SECRET_PEPPER: process.env.BCRYPT_SECRET_PEPPER || "bcrypt_secret_pepper",

  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || "access_secret_key",
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || "refresh_secret_key",
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || "7d",

  // Client branding printed on emails (same values the frontend reads as VITE_API_CLIENT_*); empty ones are not printed
  CLIENT_NAME: (process.env.CLIENT_NAME || "").trim(),
  CLIENT_COMPANY_NAME: (process.env.CLIENT_COMPANY_NAME || "").trim(),
  CLIENT_ADDRESS: (process.env.CLIENT_ADDRESS || "").trim(),
  CLIENT_PHONE: (process.env.CLIENT_PHONE || "").trim(),
  CLIENT_EMAIL: (process.env.CLIENT_EMAIL || "").trim(),
  CLIENT_GSTIN: (process.env.CLIENT_GSTIN || "").trim(),
  POWERED_BY: (process.env.POWERED_BY || "VCODE.DEV").trim(),

  // Email Notification System Configuration
  EMAIL_SERVICE: process.env.EMAIL_SERVICE || "gmail",
  EMAIL_USER: process.env.EMAIL_USER || "",
  EMAIL_PASS: process.env.EMAIL_PASS || "",
  // The sender display name defaults to the client's company name; set EMAIL_FROM only to override the whole header
  EMAIL_FROM: process.env.EMAIL_FROM || "",
  // Email each bill to the customer / supplier too when they have an email address (set false to turn off)
  CLIENT_BILL_EMAILS_ENABLED: process.env.CLIENT_BILL_EMAILS_ENABLED !== "false",
  OWNER_NOTIFICATION_EMAILS: (process.env.OWNER_NOTIFICATION_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean),

  // Daily Business Summary Cron (6:00 PM IST)
  DAILY_SUMMARY_ENABLED: process.env.DAILY_SUMMARY_ENABLED !== "false",
  DAILY_SUMMARY_CRON: process.env.DAILY_SUMMARY_CRON || "0 18 * * *",
  DAILY_SUMMARY_TIMEZONE: process.env.DAILY_SUMMARY_TIMEZONE || "Asia/Kolkata",
  // Vercel Cron calls /api/v1/cron/daily-summary with "Authorization: Bearer <CRON_SECRET>"
  CRON_SECRET: process.env.CRON_SECRET || "",
});

export default ENV;
