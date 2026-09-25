import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/attendance";

export const attendanceService = {
    getAllAttendance: (params) => apiClient.get(`${BASE_URL}`, { params }),
    getEmployeeAttendanceById: (id, params) => apiClient.get(`${BASE_URL}/${id}`, { params }),
    markAttendance: (data) => apiClient.post(`${BASE_URL}`, data),
    updateAttendance: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
};
