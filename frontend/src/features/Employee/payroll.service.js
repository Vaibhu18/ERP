import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/payment";

export const paymentService = {
    getPendingSalaryEmployees: (params = {}) => apiClient.get(`${BASE_URL}/pending`, { params }),
    getPaidSalaryEmployees: (params = {}) => apiClient.get(`${BASE_URL}/paid`, { params }),
    getPayments: (params = {}) => apiClient.get(`${BASE_URL}`, { params }),
    getPaymentById: (paymentId) => apiClient.get(`${BASE_URL}/${paymentId}`),
    addPayment: (data) => apiClient.post(`${BASE_URL}`, data),
    updatePayment: (paymentId, data) => apiClient.put(`${BASE_URL}/${paymentId}`, data),
    deletePayment: (paymentId) => apiClient.delete(`${BASE_URL}/${paymentId}`),
};

export const payrollService = paymentService;

export default paymentService;
