import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { accountService } from "./account.service";
import { getLast30DaysRange } from "@/utils/dateUtils";

const AccountContext = createContext(null);

export const AccountProvider = ({ children }) => {
    const defaultRange = useMemo(() => getLast30DaysRange(), []);

    const [account, setAccount] = useState({
        balance: 0,
        receivableAmount: 0,
        payableAmount: 0,
    });
    const [transactions, setTransactions] = useState([]);
    const [isAccountLoading, setIsAccountLoading] = useState(false);
    const [isTransactionsLoading, setIsTransactionsLoading] = useState(false);
    const [editingTransaction, setEditingTransaction] = useState(null);
    const [dateRange, setDateRange] = useState({
        startDate: defaultRange.startDate,
        endDate: defaultRange.endDate,
    });

    // Fetch Account Global Metrics (Balance, Total Receivable, Total Payable)
    const fetchAccount = useCallback(async () => {
        setIsAccountLoading(true);
        try {
            const response = await accountService.getAccount();
            const accountData = response?.data?.data?.account || {
                balance: 0,
                receivableAmount: 0,
                payableAmount: 0,
            };
            setAccount(accountData);
            return accountData;
        } catch (error) {
            console.error("Fetch account failed:", error);
            throw error;
        } finally {
            setIsAccountLoading(false);
        }
    }, []);

    // Fetch Transactions by Date Range
    const fetchTransactions = useCallback(async (customStart = dateRange.startDate, customEnd = dateRange.endDate) => {
        setIsTransactionsLoading(true);
        try {
            const response = await accountService.getTransactions({
                startDate: customStart,
                endDate: customEnd,
            });
            const txData = response?.data?.data?.transactions || [];
            setTransactions(Array.isArray(txData) ? txData : []);
            return txData;
        } catch (error) {
            console.error("Fetch transactions failed:", error);
            throw error;
        } finally {
            setIsTransactionsLoading(false);
        }
    }, [dateRange.startDate, dateRange.endDate]);

    // Initial Data Fetch
    useEffect(() => {
        fetchAccount();
        fetchTransactions();
    }, [fetchAccount, fetchTransactions]);

    // Add Transaction
    const addTransaction = useCallback(async (data) => {
        try {
            const response = await accountService.addTransaction(data);
            const newTx = response?.data?.data?.transaction;
            if (newTx) {
                setTransactions((prev) => [newTx, ...prev]);
            }
            // Auto refresh account balance and totals
            fetchAccount();
            return newTx;
        } catch (error) {
            console.error("Add transaction failed:", error);
            throw error;
        }
    }, [fetchAccount]);

    // Update Transaction
    const updateTransaction = useCallback(async (id, data) => {
        try {
            const response = await accountService.updateTransaction(id, data);
            const updated = response?.data?.data?.transaction;
            if (updated) {
                setTransactions((prev) =>
                    prev.map((tx) => ((tx._id || tx.id) === id ? updated : tx))
                );
            }
            // Auto refresh account balance and totals
            fetchAccount();
            return updated;
        } catch (error) {
            console.error("Update transaction failed:", error);
            throw error;
        }
    }, [fetchAccount]);

    // Delete Transaction
    const deleteTransaction = useCallback(async (id) => {
        try {
            await accountService.deleteTransaction(id);
            setTransactions((prev) => prev.filter((tx) => (tx._id || tx.id) !== id));
            // Auto refresh account balance and totals
            fetchAccount();
        } catch (error) {
            console.error("Delete transaction failed:", error);
            throw error;
        }
    }, [fetchAccount]);

    const value = useMemo(
        () => ({
            account,
            transactions,
            isAccountLoading,
            isTransactionsLoading,
            editingTransaction,
            setEditingTransaction,
            dateRange,
            setDateRange,
            fetchAccount,
            fetchTransactions,
            addTransaction,
            updateTransaction,
            deleteTransaction,
        }),
        [
            account,
            transactions,
            isAccountLoading,
            isTransactionsLoading,
            editingTransaction,
            dateRange,
            fetchAccount,
            fetchTransactions,
            addTransaction,
            updateTransaction,
            deleteTransaction,
        ]
    );

    return (
        <AccountContext.Provider value={value}>
            {children}
        </AccountContext.Provider>
    );
};

export const useAccount = () => {
    const context = useContext(AccountContext);
    if (!context) {
        throw new Error("useAccount must be used within an <AccountProvider>");
    }
    return context;
};

export default AccountContext;
