import apiClient from "@/utils/axios/axiosInstance";

const ACCOUNT_BASE_URL = "/v1/account";
const TRANSACTION_BASE_URL = "/v1/transaction";

export const accountService = {
    // Account balances (balance, receivableAmount, payableAmount)
    getAccount: () => apiClient.get(`${ACCOUNT_BASE_URL}`),

    // Transactions with optional date filters { startDate, endDate }
    getTransactions: (params) => apiClient.get(`${TRANSACTION_BASE_URL}`, { params }),

    // Single transaction details
    getTransactionById: (id) => apiClient.get(`${TRANSACTION_BASE_URL}/${id}`),

    // Add new credit/debit transaction
    addTransaction: (data) => apiClient.post(`${TRANSACTION_BASE_URL}`, data),

    // Update existing transaction (within 48 hrs, by creator)
    updateTransaction: (id, data) => apiClient.put(`${TRANSACTION_BASE_URL}/${id}`, data),

    // Delete existing transaction (within 48 hrs, by creator)
    deleteTransaction: (id) => apiClient.delete(`${TRANSACTION_BASE_URL}/${id}`),
};

export default accountService;
