import axios from "axios";

/**
 * Production-ready Axios instance for Swara Enterprises ERP.
 * - withCredentials: true  → sends HttpOnly cookies on every request
 * - Single-flight Auto Refresh: on 401, queues all concurrent requests and performs exactly 1 token refresh
 * - On unrecoverable 401: flushes queue with error and notifies AuthContext via 'auth:logout'
 */

const BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/$/, "");

export const apiClient = axios.create({
    baseURL: BASE_URL,
    headers: { "Content-Type": "application/json" },
    withCredentials: true, // critical — sends HttpOnly auth cookies
    timeout: 30_000,
});

/* ── Single-flight Refresh Queue ── */
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve();
        }
    });
    failedQueue = [];
};

/* ── Request Interceptor ── */
apiClient.interceptors.request.use(
    (config) => {
        if (!config.headers["Content-Type"]) {
            config.headers["Content-Type"] = "application/json";
        }
        return config;
    },
    (error) => Promise.reject(error)
);

/* ── Response Interceptor ── */
apiClient.interceptors.response.use(
    (response) => response,

    async (error) => {
        const originalRequest = error.config;

        // Skip retry for auth credentials & refresh endpoints
        const isAuthEndpoint =
            originalRequest?.url?.includes("/v1/auth/login") ||
            originalRequest?.url?.includes("/v1/auth/register") ||
            originalRequest?.url?.includes("/v1/auth/refresh-token") ||
            originalRequest?.url?.includes("/v1/auth/google");

        if (
            error.response?.status === 401 &&
            originalRequest &&
            !originalRequest._retry &&
            !isAuthEndpoint
        ) {
            if (isRefreshing) {
                // If a token refresh is already in flight, queue this request until completed
                return new Promise((resolve, reject) => {
                    failedQueue.push({
                        resolve: () => resolve(apiClient(originalRequest)),
                        reject: (err) => reject(err),
                    });
                });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                // Attempt single silent token refresh
                await apiClient.post("/v1/auth/refresh-token");
                processQueue(null);
                return apiClient(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError);
                window.dispatchEvent(new CustomEvent("auth:logout"));
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

export default apiClient;
