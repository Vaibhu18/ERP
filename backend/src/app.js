import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import passport from "./config/passport.js";
import { errorResponse, successResponse } from "./utils/response.js";
import ENV from "./config/env.js";
import authRoutes from "./routes/auth.route.js";
import employeeRoutes from "./routes/employee.route.js";
import productRoutes from "./routes/product.route.js";
import customerRoutes from "./routes/customer.route.js";
import attendanceRoutes from "./routes/attendance.route.js";
import productionRoutes from "./routes/production.route.js";
import purchaseRoutes from "./routes/purchase.route.js";
import sellRoutes from "./routes/sell.route.js";
import transactionRoutes from "./routes/transaction.route.js";
import paymentRoutes from "./routes/payment.route.js";
import accountRoutes from "./routes/account.route.js";
import storeRoutes from "./routes/store.route.js";
import scrapCleaningRoutes from "./routes/scrapCleaning.route.js";
import expenseRoutes from "./routes/expense.route.js";
import dashboardRoutes from "./routes/dashboard.route.js";
import cronRoutes from "./routes/cron.route.js";

const app = express();

// Trust reverse proxy on Render / cloud providers
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// CORS configuration
const allowedOrigins = [
    ENV.CLIENT_URL_DEV,
    ENV.CLIENT_URL_PROD,
].filter(Boolean);

app.use(cors({
    origin: [
        ENV.CLIENT_URL_DEV,
        ENV.CLIENT_URL_PROD,
    ],
    credentials: true,
}));

// Body & Cookie parsers
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(passport.initialize());

// Rate Limiter for Auth Routes
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        success: false,
        errorType: "TOO_MANY_REQUESTS",
        message: "Too many authentication attempts, please try again later."
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// High-capacity Rate Limiter for Business API Routes
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    message: {
        success: false,
        errorType: "TOO_MANY_REQUESTS",
        message: "Too many requests, please try again later."
    },
    standardHeaders: true,
    legacyHeaders: false,
});

app.get("/", (_, res) => {
    return successResponse(res, 200, `${ENV.WEB_NAME} API is running`);
});

app.use("/api/v1/auth", authLimiter, authRoutes);
app.use("/api/v1/employee", employeeRoutes);
app.use("/api/v1/product", apiLimiter, productRoutes);
app.use("/api/v1/customer", apiLimiter, customerRoutes);
app.use("/api/v1/attendance", apiLimiter, attendanceRoutes);
app.use("/api/v1/production", apiLimiter, productionRoutes);
app.use("/api/v1/purchase", apiLimiter, purchaseRoutes);
app.use("/api/v1/sell", apiLimiter, sellRoutes);
app.use("/api/v1/transaction", apiLimiter, transactionRoutes);
app.use("/api/v1/payment", apiLimiter, paymentRoutes);
app.use("/api/v1/account", apiLimiter, accountRoutes);
app.use("/api/v1/store", apiLimiter, storeRoutes);
app.use("/api/v1/scrap-cleaning", apiLimiter, scrapCleaningRoutes);
app.use("/api/v1/expense", apiLimiter, expenseRoutes);
app.use("/api/v1/dashboard", apiLimiter, dashboardRoutes);
app.use("/api/v1/cron", cronRoutes);

// 404 handler
app.use((req, res) => {
    return errorResponse(res, 404, "ROUTE_NOT_FOUND", `Route ${req.method} ${req.originalUrl} not found`);
});

// Centralized error handler
app.use((err, req, res, next) => {
    console.error("Unhandled Application Error:", err);
    if (err instanceof SyntaxError && "body" in err) {
        return errorResponse(res, 400, "INVALID_REQUEST_BODY", "Malformed JSON body.");
    }
    return errorResponse(res, err.status || 500, err.code || "INTERNAL_SERVER_ERROR", err.message || "Something went wrong.");
});

export default app;
