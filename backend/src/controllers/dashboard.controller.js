import { sendError } from "../services/bill.service.js";
import {
    getActivity,
    getAgeing,
    getAlerts,
    getInventory,
    getSummary,
    getTrends,
    getWorkforce,
    resolveRange,
} from "../services/dashboard.service.js";
import { isValidIsoDate } from "../services/dailyReport.service.js";
import { sendDailySummaryEmail } from "../services/email.service.js";
import { errorResponse, successResponse } from "../utils/response.js";

/** Wraps a dashboard query: runs it, returns the standard success body, maps thrown errors. */
const endpoint = (name, query) => async (req, res) => {
    try {
        const data = await query(req);
        return successResponse(res, 200, `Dashboard ${name} fetched successfully.`, data);
    } catch (error) {
        return sendError(res, error, `Dashboard ${name}`);
    }
};

export const dashboardSummary = endpoint("summary", (req) => getSummary(resolveRange(req.query)));
export const dashboardTrends = endpoint("trends", (req) => getTrends(resolveRange(req.query)));
export const dashboardAgeing = endpoint("ageing", () => getAgeing());
export const dashboardInventory = endpoint("inventory", () => getInventory());
export const dashboardAlerts = endpoint("alerts", () => getAlerts());
export const dashboardActivity = endpoint("activity", () => getActivity());
export const dashboardWorkforce = endpoint("workforce", (req) => getWorkforce(resolveRange(req.query)));

const SUMMARY_FAILURES = {
    SMTP_NOT_CONFIGURED: [503, "Email is not configured. Set EMAIL_USER and EMAIL_PASS."],
    NO_RECIPIENTS: [503, "No recipients. Set OWNER_NOTIFICATION_EMAILS."],
};

/** Sends the daily summary now (optionally for ?date=YYYY-MM-DD) so the email can be previewed on demand. */
export const triggerDailySummaryEmail = async (req, res) => {
    const date = req.query.date || req.body?.date;
    if (date && !isValidIsoDate(date)) {
        return errorResponse(res, 400, "INVALID_DATE", "Date must be written as YYYY-MM-DD.");
    }

    const result = await sendDailySummaryEmail(date || undefined);
    if (result.success) {
        return successResponse(res, 200, "Daily summary email sent.", { date: date || "today", messageId: result.messageId });
    }
    const [status, message] = SUMMARY_FAILURES[result.reason] || [502, `Daily summary email could not be sent: ${result.error || result.reason}`];
    return errorResponse(res, status, result.reason || "EMAIL_FAILED", message);
};

