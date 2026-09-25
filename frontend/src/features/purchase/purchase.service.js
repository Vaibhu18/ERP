import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/purchase";

export const purchaseService = {
    getPurchases: (params = {}) => apiClient.get(`${BASE_URL}`, { params }),
    getPurchaseById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    addPurchase: (data) => apiClient.post(`${BASE_URL}`, data),
    updatePurchase: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    deletePurchase: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};

export default purchaseService;
