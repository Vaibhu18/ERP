import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, } from "react";
import { employeeService } from "./employee.service";

const EmployeeContext = createContext(null);

export const EmployeeProvider = ({ children }) => {
    const [employees, setEmployees] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [editingEmployee, setEditingEmployee] = useState(null);

    const getEmployeeList = useCallback(async (params = {}) => {
        setIsLoading(true);
        try {
            const response = await employeeService.getEmployeeList(params);
            const employeeData =
                response?.data?.data?.employees ||
                response?.data?.data ||
                [];
            const count = response?.data?.data?.totalCount ?? employeeData.length;

            setEmployees(Array.isArray(employeeData) ? employeeData : []);
            setTotalCount(count);
            return employeeData;
        } catch (error) {
            console.error("Get employee list failed:", error);
            throw error;
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        getEmployeeList();
    }, [getEmployeeList]);

    const addEmployee = useCallback(async (data) => {
        try {
            const response = await employeeService.addEmployee(data);
            const newEmployee = response?.data?.data?.employee || response?.data?.data;
            if (newEmployee) {
                setEmployees((prev) => [newEmployee, ...prev]);
                setTotalCount((prev) => prev + 1);
            }
            return newEmployee;
        } catch (error) {
            console.error("Add employee failed:", error);
            throw error;
        }
    }, []);

    const updateEmployee = useCallback(async (id, data) => {
        try {
            const response = await employeeService.updateEmployee(id, data);
            const updated = response?.data?.data?.employee || response?.data?.data;
            if (updated) {
                setEmployees((prev) => prev.map((emp) => ((emp._id || emp.id) === id ? updated : emp)));
            }
            return updated;
        } catch (error) {
            console.error("Update employee failed:", error);
            throw error;
        }
    }, []);

    const deleteEmployee = useCallback(async (id) => {
        try {
            await employeeService.deleteEmployee(id);
            setEmployees((prev) => prev.filter((emp) => (emp._id || emp.id) !== id));
            setTotalCount((prev) => Math.max(0, prev - 1));
        } catch (error) {
            console.error("Delete employee failed:", error);
            throw error;
        }
    }, []);

    const toggleStatus = useCallback(async (id) => {
        try {
            const response = await employeeService.toggleStatus(id);
            const updated =
                response?.data?.data?.employee || response?.data?.data;
            if (updated) {
                setEmployees((prev) => prev.map((emp) => ((emp._id || emp.id) === id ? updated : emp)));
            }
            return updated;
        } catch (error) {
            console.error("Toggle employee status failed:", error);
            throw error;
        }
    }, []);

    // Gives or receives an advance; the response carries the employee's new total, which is the only thing that changes in the list
    const changeAdvance = useCallback(async (request, id, data) => {
        const response = await request(id, data);
        const updated = response?.data?.data?.employee;
        if (updated) {
            setEmployees((prev) => prev.map((emp) => ((emp._id || emp.id) === id ? { ...emp, advancedAmount: updated.advancedAmount } : emp)));
        }
        return updated;
    }, []);

    const giveAdvance = useCallback((id, data) => changeAdvance(employeeService.giveAdvance, id, data), [changeAdvance]);
    const receiveAdvance = useCallback((id, data) => changeAdvance(employeeService.receiveAdvance, id, data), [changeAdvance]);

    const value = useMemo(
        () => ({
            employees,
            totalCount,
            isLoading,
            editingEmployee,
            setEditingEmployee,
            getEmployeeList,
            addEmployee,
            updateEmployee,
            deleteEmployee,
            toggleStatus,
            giveAdvance,
            receiveAdvance,
        }),
        [
            employees,
            totalCount,
            isLoading,
            editingEmployee,
            getEmployeeList,
            addEmployee,
            updateEmployee,
            deleteEmployee,
            toggleStatus,
            giveAdvance,
            receiveAdvance,
        ]
    );

    return (
        <EmployeeContext.Provider value={value}>
            {children}
        </EmployeeContext.Provider>
    );
};

export const useEmployee = () => {
    const context = useContext(EmployeeContext);
    if (!context) {
        throw new Error("useEmployee must be used within an <EmployeeProvider>");
    }
    return context;
};