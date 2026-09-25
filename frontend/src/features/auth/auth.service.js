import apiClient from "@/utils/axios/axiosInstance";

const AUTH_BASE = "/v1/auth";

export const authService = {
    login: (data) => apiClient.post(`${AUTH_BASE}/login`, data),
    register: (data) => apiClient.post(`${AUTH_BASE}/register`, data),
    logout: () => apiClient.post(`${AUTH_BASE}/logout`),
    getMe: () => apiClient.get(`${AUTH_BASE}/me`),
}