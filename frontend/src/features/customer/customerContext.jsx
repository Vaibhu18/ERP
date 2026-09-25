import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { customerService } from "./customer.service";

const CustomerContext = createContext(null);

export const CustomerProvider = ({ children }) => {
    const [customers, setCustomers] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState(null);

    const getCustomerList = useCallback(async (params = {}) => {
        setIsLoading(true);
        try {
            const response = await customerService.getCustomerList(params);
            const customerData =
                response?.data?.data?.customers ||
                response?.data?.data ||
                [];
            const count = response?.data?.data?.totalCount ?? customerData.length;

            setCustomers(Array.isArray(customerData) ? customerData : []);
            setTotalCount(count);
            return customerData;
        } catch (error) {
            console.error("Get customer list failed:", error);
            throw error;
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        getCustomerList();
    }, [getCustomerList]);

    const addCustomer = useCallback(async (data) => {
        try {
            const response = await customerService.addCustomer(data);
            const newCustomer = response?.data?.data?.customer || response?.data?.data;
            if (newCustomer) {
                setCustomers((prev) => [newCustomer, ...prev]);
                setTotalCount((prev) => prev + 1);
            }
            return newCustomer;
        } catch (error) {
            console.error("Add customer failed:", error);
            throw error;
        }
    }, []);

    const updateCustomer = useCallback(async (id, data) => {
        try {
            const response = await customerService.updateCustomer(id, data);
            const updated = response?.data?.data?.customer || response?.data?.data;
            if (updated) {
                setCustomers((prev) =>
                    prev.map((c) => ((c._id || c.id) === id ? updated : c))
                );
            }
            return updated;
        } catch (error) {
            console.error("Update customer failed:", error);
            throw error;
        }
    }, []);

    const deleteCustomer = useCallback(async (id) => {
        try {
            await customerService.deleteCustomer(id);
            setCustomers((prev) => prev.filter((c) => (c._id || c.id) !== id));
            setTotalCount((prev) => Math.max(0, prev - 1));
        } catch (error) {
            console.error("Delete customer failed:", error);
            throw error;
        }
    }, []);

    const toggleStatus = useCallback(async (id) => {
        try {
            const response = await customerService.toggleStatus(id);
            const updated = response?.data?.data?.customer || response?.data?.data;
            if (updated) {
                setCustomers((prev) =>
                    prev.map((c) => ((c._id || c.id) === id ? updated : c))
                );
            }
            return updated;
        } catch (error) {
            console.error("Toggle customer status failed:", error);
            throw error;
        }
    }, []);

    const getCustomerById = useCallback(async (id) => {
        try {
            const response = await customerService.getCustomerById(id);
            return response?.data?.data?.customer || response?.data?.data;
        } catch (error) {
            console.error("Get customer by id failed:", error);
            throw error;
        }
    }, []);

    const value = useMemo(
        () => ({
            customers,
            totalCount,
            isLoading,
            editingCustomer,
            setEditingCustomer,
            getCustomerList,
            addCustomer,
            updateCustomer,
            deleteCustomer,
            toggleStatus,
            getCustomerById,
        }),
        [
            customers,
            totalCount,
            isLoading,
            editingCustomer,
            getCustomerList,
            addCustomer,
            updateCustomer,
            deleteCustomer,
            toggleStatus,
            getCustomerById,
        ]
    );

    return (
        <CustomerContext.Provider value={value}>
            {children}
        </CustomerContext.Provider>
    );
};

export const useCustomer = () => {
    const context = useContext(CustomerContext);
    if (!context) {
        throw new Error("useCustomer must be used within a <CustomerProvider>");
    }
    return context;
};

export default CustomerContext;
