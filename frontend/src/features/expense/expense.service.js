import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/expense";

export const expenseService = {
    // { startDate, endDate, category? }
    getExpenses: (params = {}) => apiClient.get(`${BASE_URL}`, { params }),
    getExpenseById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    addExpense: (data) => apiClient.post(`${BASE_URL}`, data),
    updateExpense: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    deleteExpense: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};

export default expenseService;
