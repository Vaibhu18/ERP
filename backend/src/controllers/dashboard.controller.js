import { sendError } from "../services/bill.service.js";
import {
    getActivity,
    getAgeing,
    getAlerts,
    getInventory,
    getSummary,
    getTrends,
    resolveRange,
} from "../services/dashboard.service.js";
import { successResponse } from "../utils/response.js";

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
