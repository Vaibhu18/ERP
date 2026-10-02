import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { dashboardService } from "./dashboard.service";
import { getDashboardPreset } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";

const DashboardContext = createContext(null);

// Last good response per section and range. It outlives the page so coming back to the dashboard
// paints instantly with the previous numbers while fresh ones load (stale-while-revalidate).
const cache = new Map();

const isCancelled = (error) => error?.code === "ERR_CANCELED" || error?.name === "CanceledError";

/**
 * One dashboard section: fetches when `enabled`, re-fetches when `scopeKey` or `refreshToken` changes,
 * cancels the request it replaces, and keeps showing the previous data while reloading.
 */
const useSection = (name, fetcher, scopeKey, enabled, refreshToken) => {
    const cacheKey = `${name}:${scopeKey}`;
    // The last settled request: which scope it was for and which refresh it answered. State only changes
    // when a response arrives, so "loading" is derived (a request is outstanding until state catches up).
    const [state, setState] = useState({ key: null, token: -1, data: null, updatedAt: null, error: "" });

    useEffect(() => {
        if (!enabled) return undefined;

        const controller = new AbortController();

        fetcher(controller.signal)
            .then((data) => {
                const entry = { data, updatedAt: Date.now() };
                cache.set(cacheKey, entry);
                setState({ key: cacheKey, token: refreshToken, ...entry, error: "" });
            })
            .catch((error) => {
                if (isCancelled(error)) return;
                const { message } = errorFormatter(error);
                setState((previous) => {
                    // Keep the last good data for this scope, or whatever is cached for it
                    const fallback = previous.key === cacheKey ? previous : cache.get(cacheKey);
                    return {
                        key: cacheKey,
                        token: refreshToken,
                        data: fallback?.data ?? null,
                        updatedAt: fallback?.updatedAt ?? null,
                        error: message,
                    };
                });
            });

        return () => controller.abort();
        // `fetcher` is rebuilt every render; the scope key and refresh token are what define a new request
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cacheKey, enabled, refreshToken]);

    // Data from a different range is never shown: for a new scope use its cache entry, or nothing yet
    const isCurrent = state.key === cacheKey;
    const cached = isCurrent ? state : cache.get(cacheKey);
    const settled = isCurrent && state.token === refreshToken;

    return {
        data: cached?.data ?? null,
        updatedAt: cached?.updatedAt ?? null,
        error: settled ? state.error : "",
        loading: !settled,
    };
};

export const DashboardProvider = ({ children }) => {
    const [range, setRange] = useState(() => getDashboardPreset("thisMonth"));
    const [refreshToken, setRefreshToken] = useState(0);

    const rangeKey = `${range.startDate}:${range.endDate}`;
    const params = useMemo(
        () => ({ startDate: range.startDate, endDate: range.endDate }),
        [range.startDate, range.endDate],
    );

    // The summary answers "what is happening" for the selected period; alerts answer "what needs attention"
    const summary = useSection("summary", (signal) => dashboardService.getSummary(params, signal), rangeKey, true, refreshToken);
    const alerts = useSection("alerts", (signal) => dashboardService.getAlerts(signal), "now", true, refreshToken);
    // Trends wait for the summary so the headline figures paint first. Ageing, stock and activity are
    // "as of now": they load straight away and a period change never refetches them.
    const trendsReady = Boolean(summary.data || summary.error);
    const trends = useSection("trends", (signal) => dashboardService.getTrends(params, signal), rangeKey, trendsReady, refreshToken);
    const workforce = useSection("workforce", (signal) => dashboardService.getWorkforce(params, signal), rangeKey, trendsReady, refreshToken);
    const ageing = useSection("ageing", (signal) => dashboardService.getAgeing(signal), "now", true, refreshToken);
    const inventory = useSection("inventory", (signal) => dashboardService.getInventory(signal), "now", true, refreshToken);
    const activity = useSection("activity", (signal) => dashboardService.getActivity(signal), "now", true, refreshToken);

    const selectPreset = useCallback((id) => setRange(getDashboardPreset(id)), []);
    const selectCustomRange = useCallback(
        ({ startDate, endDate }) => setRange({ id: "custom", label: "Custom range", startDate, endDate }),
        [],
    );
    const refresh = useCallback(() => setRefreshToken((token) => token + 1), []);

    const sections = { summary, alerts, trends, workforce, ageing, inventory, activity };
    const isLoading = Object.values(sections).some((section) => section.loading);

    const value = {
        range,
        selectPreset,
        selectCustomRange,
        refresh,
        isLoading,
        updatedAt: summary.updatedAt,
        // The summary tells the page which financial widgets this user may see (see backend `scope`)
        canViewFinancials: summary.data?.scope?.canViewFinancials ?? true,
        ...sections,
    };

    return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useDashboard = () => {
    const context = useContext(DashboardContext);
    if (!context) throw new Error("useDashboard must be used within a DashboardProvider");
    return context;
};
