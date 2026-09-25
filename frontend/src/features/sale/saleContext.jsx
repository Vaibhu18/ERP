import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { saleService } from "./sale.service";
import { getLast30DaysRange } from "@/utils/dateUtils";

const SaleContext = createContext(null);

export const SaleProvider = ({ children }) => {
    const [sells, setSells] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [editingSell, setEditingSell] = useState(null);
    const [dateRange, setDateRange] = useState(() => getLast30DaysRange());

    const getSells = useCallback(async (customParams) => {
        setIsLoading(true);
        try {
            const params = {
                startDate: customParams?.startDate || dateRange.startDate,
                endDate: customParams?.endDate || dateRange.endDate,
                ...customParams,
            };

            const response = await saleService.getSells(params);
            const sellsData =
                response?.data?.data?.sells ||
                response?.data?.data ||
                [];

            const list = Array.isArray(sellsData) ? sellsData : [];
            setSells(list);
            setTotalCount(list.length);
            return list;
        } catch (error) {
            console.error("Get sales list failed:", error);
            throw error;
        } finally {
            setIsLoading(false);
        }
    }, [dateRange.startDate, dateRange.endDate]);

    useEffect(() => {
        getSells();
    }, [getSells]);

    const addSell = useCallback(async (data) => {
        try {
            const response = await saleService.addSell(data);
            const newSell = response?.data?.data?.sell || response?.data?.data;
            if (newSell) {
                setSells((prev) => [newSell, ...prev]);
                setTotalCount((prev) => prev + 1);
            }
            return newSell;
        } catch (error) {
            console.error("Add sale bill failed:", error);
            throw error;
        }
    }, []);

    const updateSell = useCallback(async (id, data) => {
        try {
            const response = await saleService.updateSell(id, data);
            const updated = response?.data?.data?.sell || response?.data?.data;
            if (updated) {
                setSells((prev) => prev.map((s) => ((s._id || s.id) === id ? updated : s)));
            }
            return updated;
        } catch (error) {
            console.error("Update sale bill failed:", error);
            throw error;
        }
    }, []);

    const deleteSell = useCallback(async (id) => {
        try {
            await saleService.deleteSell(id);
            setSells((prev) => prev.filter((s) => (s._id || s.id) !== id));
            setTotalCount((prev) => Math.max(0, prev - 1));
        } catch (error) {
            console.error("Delete sale bill failed:", error);
            throw error;
        }
    }, []);

    const value = useMemo(
        () => ({
            sells,
            totalCount,
            isLoading,
            editingSell,
            setEditingSell,
            dateRange,
            setDateRange,
            getSells,
            addSell,
            updateSell,
            deleteSell,
        }),
        [
            sells,
            totalCount,
            isLoading,
            editingSell,
            dateRange,
            getSells,
            addSell,
            updateSell,
            deleteSell,
        ]
    );

    return (
        <SaleContext.Provider value={value}>
            {children}
        </SaleContext.Provider>
    );
};

export const useSale = () => {
    const context = useContext(SaleContext);
    if (!context) {
        throw new Error("useSale must be used within a <SaleProvider>");
    }
    return context;
};

export default SaleContext;
