import apiClient from "@/utils/axios/axiosInstance";

const DASHBOARD_BASE_URL = "/v1/dashboard";

const get = (path, params, signal) =>
    apiClient.get(`${DASHBOARD_BASE_URL}/${path}`, { params, signal }).then((response) => response?.data?.data);

// Read-only aggregates; each call is scoped by `{ startDate, endDate }` where it makes sense
export const dashboardService = {
    getSummary: (range, signal) => get("summary", range, signal),
    getTrends: (range, signal) => get("trends", range, signal),
    getWorkforce: (range, signal) => get("workforce", range, signal),
    // Ageing, inventory, alerts and activity are "as of now" and ignore the range
    getAgeing: (signal) => get("ageing", undefined, signal),
    getInventory: (signal) => get("inventory", undefined, signal),
    getAlerts: (signal) => get("alerts", undefined, signal),
    getActivity: (signal) => get("activity", undefined, signal),
};

export default dashboardService;
