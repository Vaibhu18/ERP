import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { purchaseService } from "./purchase.service";
import { getLast30DaysRange } from "@/utils/dateUtils";

const PurchaseContext = createContext(null);

export const PurchaseProvider = ({ children }) => {
    const [purchases, setPurchases] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [editingPurchase, setEditingPurchase] = useState(null);
    const [dateRange, setDateRange] = useState(() => getLast30DaysRange());

    const getPurchases = useCallback(async (customParams) => {
        setIsLoading(true);
        try {
            const params = {
                startDate: customParams?.startDate || dateRange.startDate,
                endDate: customParams?.endDate || dateRange.endDate,
                ...customParams,
            };

            const response = await purchaseService.getPurchases(params);
            const purchasesData =
                response?.data?.data?.purchases ||
                response?.data?.data ||
                [];

            const list = Array.isArray(purchasesData) ? purchasesData : [];
            setPurchases(list);
            setTotalCount(list.length);
            return list;
        } catch (error) {
            console.error("Get purchases list failed:", error);
            throw error;
        } finally {
            setIsLoading(false);
        }
    }, [dateRange.startDate, dateRange.endDate]);

    useEffect(() => {
        getPurchases();
    }, [getPurchases]);

    const addPurchase = useCallback(async (data) => {
        try {
            const response = await purchaseService.addPurchase(data);
            const newPurchase = response?.data?.data?.purchase || response?.data?.data;
            if (newPurchase) {
                setPurchases((prev) => [newPurchase, ...prev]);
                setTotalCount((prev) => prev + 1);
            }
            return newPurchase;
        } catch (error) {
            console.error("Add purchase bill failed:", error);
            throw error;
        }
    }, []);

    const updatePurchase = useCallback(async (id, data) => {
        try {
            const response = await purchaseService.updatePurchase(id, data);
            const updated = response?.data?.data?.purchase || response?.data?.data;
            if (updated) {
                setPurchases((prev) => prev.map((p) => ((p._id || p.id) === id ? updated : p)));
            }
            return updated;
        } catch (error) {
            console.error("Update purchase bill failed:", error);
            throw error;
        }
    }, []);

    const deletePurchase = useCallback(async (id) => {
        try {
            await purchaseService.deletePurchase(id);
            setPurchases((prev) => prev.filter((p) => (p._id || p.id) !== id));
            setTotalCount((prev) => Math.max(0, prev - 1));
        } catch (error) {
            console.error("Delete purchase bill failed:", error);
            throw error;
        }
    }, []);

    const value = useMemo(
        () => ({
            purchases,
            totalCount,
            isLoading,
            editingPurchase,
            setEditingPurchase,
            dateRange,
            setDateRange,
            getPurchases,
            addPurchase,
            updatePurchase,
            deletePurchase,
        }),
        [
            purchases,
            totalCount,
            isLoading,
            editingPurchase,
            dateRange,
            getPurchases,
            addPurchase,
            updatePurchase,
            deletePurchase,
        ]
    );

    return (
        <PurchaseContext.Provider value={value}>
            {children}
        </PurchaseContext.Provider>
    );
};

export const usePurchase = () => {
    const context = useContext(PurchaseContext);
    if (!context) {
        throw new Error("usePurchase must be used within a <PurchaseProvider>");
    }
    return context;
};

export default PurchaseContext;
