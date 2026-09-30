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

});

export default ENV;
