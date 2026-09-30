import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/scrap-cleaning";

export const scrapCleaningService = {
    getTeams: () => apiClient.get(`${BASE_URL}/teams`),
    createTeam: (data) => apiClient.post(`${BASE_URL}/teams`, data),
    updateTeam: (teamId, data) => apiClient.put(`${BASE_URL}/teams/${teamId}`, data),
    toggleTeamStatus: (teamId) => apiClient.patch(`${BASE_URL}/teams/${teamId}/status`),
    deleteTeam: (teamId) => apiClient.delete(`${BASE_URL}/teams/${teamId}`),

    // { month: "YYYY-MM", teamId? } → { summary, entries, payments }
    getLedger: (params = {}) => apiClient.get(`${BASE_URL}/ledger`, { params }),

    addEntry: (data) => apiClient.post(`${BASE_URL}/entries`, data),
    updateEntry: (entryId, data) => apiClient.put(`${BASE_URL}/entries/${entryId}`, data),
    deleteEntry: (entryId) => apiClient.delete(`${BASE_URL}/entries/${entryId}`),

    addPayment: (data) => apiClient.post(`${BASE_URL}/payments`, data),
    updatePayment: (paymentId, data) => apiClient.put(`${BASE_URL}/payments/${paymentId}`, data),
    deletePayment: (paymentId) => apiClient.delete(`${BASE_URL}/payments/${paymentId}`),
};

export default scrapCleaningService;
