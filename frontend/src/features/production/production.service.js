import apiClient from "@/utils/axios/axiosInstance";

const PRODUCTION_BASE = "/v1/production";
const STORE_BASE = "/v1/store";

export const productionService = {
    getProductions: (params = {}) => apiClient.get(`${PRODUCTION_BASE}`, { params }),
    addProduction: (data) => apiClient.post(`${PRODUCTION_BASE}`, data),
    updateProduction: (id, data) => apiClient.put(`${PRODUCTION_BASE}/${id}`, data),
    getAvailableStock: () => apiClient.get(`${STORE_BASE}`),
};

export default productionService;
