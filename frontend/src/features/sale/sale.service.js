import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/sell";

export const saleService = {
    getSells: (params = {}) => apiClient.get(`${BASE_URL}`, { params }),
    getSellById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    addSell: (data) => apiClient.post(`${BASE_URL}`, data),
    updateSell: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    deleteSell: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};

export default saleService;
