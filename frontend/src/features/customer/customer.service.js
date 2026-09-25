import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/customer";

export const customerService = {
    getCustomerList: (params) => apiClient.get(`${BASE_URL}`, { params }),
    getCustomerById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    addCustomer: (data) => apiClient.post(`${BASE_URL}`, data),
    updateCustomer: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    toggleStatus: (id) => apiClient.patch(`${BASE_URL}/${id}/status`),
    deleteCustomer: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};

export default customerService;
