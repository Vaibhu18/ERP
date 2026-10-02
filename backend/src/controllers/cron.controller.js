import { timingSafeEqual } from "node:crypto";
import ENV from "../config/env.js";
import { sendDailySummaryEmail } from "../services/email.service.js";
import { errorResponse, successResponse } from "../utils/response.js";

const isAuthorized = (header = "") => {
    const expected = Buffer.from(`Bearer ${ENV.CRON_SECRET}`);
    const given = Buffer.from(header);
    return given.length === expected.length && timingSafeEqual(given, expected);
};

/**
 * Daily summary trigger for Vercel Cron (vercel.json), where there is no long-running server for the
 * node-cron job in config/cron.js. Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export const runDailySummary = async (req, res) => {
    if (!ENV.CRON_SECRET) {
        return errorResponse(res, 503, "CRON_NOT_CONFIGURED", "CRON_SECRET is not set.");
    }
    if (!isAuthorized(req.headers.authorization)) {
        return errorResponse(res, 401, "UNAUTHORIZED", "Invalid cron credentials.");
    }
    if (!ENV.DAILY_SUMMARY_ENABLED) {
        return successResponse(res, 200, "Daily summary is disabled.", { skipped: true });
    }

    const result = await sendDailySummaryEmail();
    if (!result.success) {
        return errorResponse(res, 502, result.reason || "EMAIL_FAILED", `Daily summary not sent: ${result.error || result.reason}`);
    }
    return successResponse(res, 200, "Daily summary email sent.", { messageId: result.messageId });
};
