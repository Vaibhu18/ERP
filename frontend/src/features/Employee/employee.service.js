import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/employee";

export const employeeService = {
    getEmployeeList: (params) => apiClient.get(`${BASE_URL}`, { params }),
    getEmployeeById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    addEmployee: (data) => apiClient.post(`${BASE_URL}`, data),
    updateEmployee: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    toggleStatus: (id) => apiClient.patch(`${BASE_URL}/${id}/status`),
    deleteEmployee: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};