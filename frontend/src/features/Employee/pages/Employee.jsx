import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
    HiOutlinePhone,
    HiOutlineIdentification,
    HiOutlineCreditCard,
    HiOutlineArrowLeft,
    HiOutlineCheck,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineExclamationTriangle,
    HiOutlineBanknotes,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { useEmployee } from "../employeeContext";
import EmployeeAdvances from "../components/EmployeeAdvances";
import GiveAdvanceModal from "../components/GiveAdvanceModal";
import { exportToExcel } from "@/utils/excelExport";
import { formatDateToISO } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";
import { employeeRegisterSchema } from "@/validations/employee.schema";
import { EMPLOYEE_TYPES, GENDERS, LANGUAGES, QUALIFICATIONS } from "@/validations/constants";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import { FormHeader, FormSection, FormActions } from "@/components/form/FormLayout";
import { FormLabel, FieldError } from "@/components/form/Field";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const matchEnum = (value, enumList, fallback = "") => {
    if (!value) return fallback;
    const trimmed = String(value).trim();
    if (enumList.includes(trimmed)) return trimmed;
    const caseMatch = enumList.find((item) => item.toLowerCase() === trimmed.toLowerCase());
    if (caseMatch) return caseMatch;
    const partialMatch = enumList.find((item) =>
        item.toLowerCase().includes(trimmed.toLowerCase()) || trimmed.toLowerCase().includes(item.toLowerCase())
    );
    if (partialMatch) return partialMatch;
    return fallback;
};

const DEFAULT_FORM_VALUES = {
    name: "",
    employeeType: "",
    perDay: 0,
    advancedAmount: 0,
    contact: "",
    adharNo: "",
    panNo: "",
    gender: "",
    qualification: "",
    nationality: "Indian",
    language: "",
    contactAddress: "",
    permanentAddress: "",
};

// =========================================================================
// TAB 1: EMPLOYEES DETAILS (AG GRID TABLE)
// =========================================================================
const EmployeeDetails = ({ onEditEmployee }) => {
    const {
        employees,
        isLoading,
        getEmployeeList,
        deleteEmployee,
        toggleStatus,
    } = useEmployee();

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [advanceTarget, setAdvanceTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const gridRef = useRef(null);

    // Toggle active status action
    const handleToggleStatus = useCallback(
        async (employee) => {
            const id = employee._id || employee.id;
            const newStatus = employee.isActive === false ? "Active" : "Inactive";
            try {
                await toggleStatus(id);
                toast.success(`Employee marked as ${newStatus}`, {
                    description: `${employee.name} is now ${newStatus.toLowerCase()}.`,
                });
            } catch (err) {
                const { title, message } = errorFormatter(err);
                toast.error(title || "Something went wrong", { description: message });
            }
        },
        [toggleStatus]
    );

    // Refresh action
    const handleRefresh = async () => {
        try {
            await getEmployeeList();
            toast.success("Employee directory refreshed");
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Something went wrong", { description: message });
        }
    };

    // Confirm and execute delete
    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setIsDeleting(true);
        try {
            const id = deleteTarget._id || deleteTarget.id;
            await deleteEmployee(id);
            toast.success("Employee deleted", {
                description: `${deleteTarget.name} has been removed.`,
            });
            setDeleteTarget(null);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Something went wrong", { description: message });
        } finally {
            setIsDeleting(false);
        }
    };

    // Export to Excel using ExcelJS
    const handleExportExcel = async () => {
        // Exactly what the table shows: search, column filters and sort
        const visibleEmployees = gridRef.current?.getVisibleRows?.() ?? employees;
        if (!visibleEmployees || visibleEmployees.length === 0) {
            toast.error("No employee data to export");
            return;
        }

        setIsExporting(true);
        try {
            const exportColumns = [
                { header: "#", key: "index", type: "index", formatter: (_, __, i) => i + 1 },
                { header: "Employee ID", key: "employeeCode" },
                { header: "Employee Name", key: "name" },
                { header: "Type", key: "employeeType" },
                { header: "Contact Number", key: "contact" },
                { header: "Aadhaar Number", key: "adharNo" },
                { header: "PAN Number", key: "panNo" },
                { header: "Gender", key: "gender" },
                { header: "Qualification", key: "qualification" },
                { header: "Language", key: "language" },
                { header: "Nationality", key: "nationality" },
                {
                    header: "Per Day (₹)",
                    key: "perDay",
                    type: "currency",
                    formatter: (val, row) => (row.employeeType === "Worker" && val !== undefined && val !== null ? Number(val) : null),
                },
                {
                    header: "Advance (₹)",
                    key: "advancedAmount",
                    type: "currency",
                    total: true,
                    formatter: (val) => Number(val || 0),
                    tone: (val) => (Number(val) > 0 ? "warning" : undefined),
                },
                {
                    header: "Status",
                    key: "isActive",
                    formatter: (val) => (val !== false ? "Active" : "Inactive"),
                    tone: (v) => (v === "Active" ? "success" : "neutral"),
                },
                { header: "Contact Address", key: "contactAddress", width: 36 },
                { header: "Permanent Address", key: "permanentAddress", width: 36 },
                { header: "Joined On", key: "createdAt", type: "date" },
            ];

            await exportToExcel({
                data: visibleEmployees,
                columns: exportColumns,
                fileName: `Employees_Directory_${formatDateToISO(new Date())}`,
                sheetName: "Employees",
                title: "Employees Directory",
                filters: [{ label: "Search", value: gridRef.current?.getSearchText?.() }],
            });

            toast.success("Excel file exported");
        } catch (err) {
            toast.error("Export failed", {
                description: err?.message || "Could not generate Excel file.",
            });
        } finally {
            setIsExporting(false);
        }
    };

    // AG Grid Column Definitions
    const columnDefs = useMemo(
        () => [
            // Serial Number
            {
                headerName: "#",
                field: "index",
                valueGetter: (params) => {
                    if (params.node && params.node.rowIndex !== null && params.node.rowIndex !== undefined) {
                        return params.node.rowIndex + 1;
                    }
                    return "";
                },
                width: 65,
                minWidth: 55,
                maxWidth: 75,
                suppressMenu: true,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "font-semibold text-muted-foreground justify-center text-center",
            },

            // Actions
            {
                headerName: "Actions",
                field: "actions",
                width: 145,
                minWidth: 135,
                maxWidth: 155,
                sortable: false,
                filter: false,
                suppressMenu: true,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const row = params.data;
                    if (!row) return null;
                    const inactive = row.isActive === false;
                    return (
                        <div className="flex items-center gap-1 h-full">
                            <button
                                type="button"
                                onClick={() => setAdvanceTarget(row)}
                                disabled={inactive}
                                className="p-1.5 rounded-md hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:text-amber-700 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                                title={inactive ? "Activate the employee to give an advance" : "Give Advance"}
                                aria-label="Give Advance"
                            >
                                <HiOutlineBanknotes className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => onEditEmployee(row)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary hover:text-primary/80 transition-colors cursor-pointer"
                                title="Edit Employee"
                                aria-label="Edit Employee"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
                                className="p-1.5 rounded-md hover:bg-red-500/10 text-red-600 dark:text-red-400 hover:text-red-700 transition-colors cursor-pointer"
                                title="Delete Employee"
                                aria-label="Delete Employee"
                            >
                                <HiOutlineTrash className="w-4 h-4" />
                            </button>
                        </div>
                    );
                },
            },

            // Status Badge
            {
                headerName: "Status",
                filter: false,
                field: "isActive",
                headerClass: "ag-header-center",
                cellClass: "text-center",
                width: 120,
                cellRenderer: (params) => {
                    const row = params.data;
                    if (!row) return null;
                    const active = params.value !== false;
                    return (
                        <button
                            type="button"
                            onClick={() => handleToggleStatus(row)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none active:scale-95 ${active
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20"
                                : "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 hover:bg-red-500/20"
                                }`}
                            title={`Click to mark as ${active ? "Inactive" : "Active"}`}
                        >
                            <span>{active ? "Active" : "Inactive"}</span>
                        </button>
                    );
                },
            },

            // Employee Type
            {
                headerName: "Type",
                field: "employeeType",
                width: 120,
                cellRenderer: (params) => {
                    const type = params.value || "Worker";
                    const isWorker = type === "Worker";
                    return (
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${isWorker
                                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                                : "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20"
                                }`}
                        >
                            {type}
                        </span>
                    );
                },
            },

            // Employee ID (e.g. SEEMP001)
            {
                headerName: "Employee ID",
                field: "employeeCode",
                width: 120,
                minWidth: 105,
                pinned: "left",
                cellClass: "font-mono text-xs font-semibold text-primary",
                valueFormatter: (params) => params.value || "—",
            },

            // Employee Name
            {
                headerName: "Name",
                field: "name",
                minWidth: 170,
                flex: 1,
                cellClass: "font-semibold text-foreground",
            },

            // Contact
            {
                headerName: "Contact",
                field: "contact",
                width: 150,
                cellClass: "text-xs tracking-wider",
                headerClass: "ag-header-center",
                cellClass: "text-center",
            },

            // Aadhaar Number
            {
                headerName: "Aadhaar No",
                field: "adharNo",
                width: 160,
                cellClass: "text-xs tracking-wider text-center",
                headerClass: "ag-header-center",
                valueFormatter: (params) => {
                    const v = params.value;
                    if (!v || String(v).length !== 12) return v || "-";
                    return `${v.slice(0, 4)} ${v.slice(4, 8)} ${v.slice(8, 12)}`;
                },
            },

            // PAN Number
            {
                headerName: "PAN No",
                field: "panNo",
                width: 140,
                cellClass: "text-xs tracking-wider text-center",
                headerClass: "ag-header-center",
            },

            // Daily Rate
            {
                headerName: "Per Rate (₹)",
                field: "perDay",
                width: 140,
                cellClass: "text-xs font-semibold text-emerald-600 dark:text-emerald-400 tracking-wider text-center",
                headerClass: "ag-header-center",
                valueFormatter: (params) => {
                    if (params.data?.employeeType === "Cleaner") return "-";
                    return params.value !== undefined && params.value !== null
                        ? `${Number(params.value).toLocaleString("en-IN")}`
                        : "0";
                },
            },

            // Advance Balance
            {
                headerName: "Advance (₹)",
                field: "advancedAmount",
                width: 140,
                cellClass: "text-xs font-semibold text-amber-600 dark:text-amber-400 tracking-wider text-center",
                headerClass: "ag-header-center",
                valueFormatter: (params) => {
                    const val = params.value;
                    return val !== undefined && val !== null ? `${Number(val).toLocaleString("en-IN")}` : "0";
                },
            },

            // Gender
            {
                headerName: "Gender",
                field: "gender",
                width: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center",
            },

            // Qualification
            {
                headerName: "Qualification",
                field: "qualification",
                minWidth: 150,
            },

            // Language
            {
                headerName: "Language",
                field: "language",
                width: 140,
                headerClass: "ag-header-center",
                cellClass: "text-center",
            },

            // Nationality
            {
                headerName: "Nationality",
                field: "nationality",
                width: 140,
                headerClass: "ag-header-center",
                cellClass: "text-center",
            },

            // Contact Address
            {
                headerName: "Contact Address",
                field: "contactAddress",
                minWidth: 220,
                tooltipField: "contactAddress",
            },

            // Permanent Address
            {
                headerName: "Permanent Address",
                field: "permanentAddress",
                minWidth: 220,
                tooltipField: "permanentAddress",
            },

            // Joined Date
            {
                headerName: "Joined Date",
                field: "createdAt",
                width: 150,
                headerClass: "ag-header-center",
                cellClass: "text-center text-muted-foreground",
                valueFormatter: (params) => {
                    if (!params.value) return "-";
                    return new Date(params.value).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    });
                },
            },
        ],
        [handleToggleStatus, onEditEmployee]
    );

    return (
        <div className="w-full space-y-3">
            {/* Grid Table with integrated Toolbar */}
            <AgGridTable
                ref={gridRef}
                rowData={employees}
                columnDefs={columnDefs}
                isLoading={isLoading}
                searchPlaceholder="Search by name, contact, Aadhaar, PAN, address..."
                enableSearch={true}
                enableExport={false}
                pagination={true}
                pageSize={15}
                pageSizeOptions={[10, 15, 25, 50, 100]}
                height="calc(100vh - 250px)"
                noRowsMessage="No employee records found. Click 'Add Employee' to register staff."
                toolbarActions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        {/* Row 1 on mobile: Refresh & Export Excel */}
                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleRefresh}
                                disabled={isLoading}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                title="Refresh Table Data"
                            >
                                <HiOutlineArrowPath className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
                                <span>Refresh</span>
                            </Button>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleExportExcel}
                                disabled={isExporting || employees.length === 0}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                title="Export to Excel Spreadsheet"
                            >
                                {isExporting ? (
                                    <CgSpinner className="w-4 h-4 animate-spin text-primary" />
                                ) : (
                                    <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
                                )}
                                <span>Export Excel</span>
                            </Button>
                        </div>

                    </div>
                }
            />

            <GiveAdvanceModal isOpen={Boolean(advanceTarget)} employee={advanceTarget} onClose={() => setAdvanceTarget(null)} />

            {/* Delete Confirmation Alert Dialog */}
            <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-full bg-red-100 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                                <HiOutlineExclamationTriangle className="size-5" />
                            </div>
                            <AlertDialogTitle>Delete Employee Confirmation</AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="pt-2">
                            Are you sure you want to delete{" "}
                            <span className="font-semibold text-foreground">{deleteTarget?.name}</span>?
                            This action will soft-delete the employee record from active operational ledgers.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            disabled={isDeleting}
                            className="bg-red-600 hover:bg-red-700 text-white"
                        >
                            {isDeleting ? (
                                <>
                                    <CgSpinner className="size-4 animate-spin mr-1.5" />
                                    <span>Deleting...</span>
                                </>
                            ) : (
                                <span>Delete Employee</span>
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

// =========================================================================
// TAB 2: ADD / EDIT EMPLOYEE FORM
// =========================================================================
const AddEmployeeForm = ({ onCancel, onSuccess }) => {
    const {
        addEmployee,
        updateEmployee,
        editingEmployee,
        setEditingEmployee,
    } = useEmployee();

    const isEditMode = Boolean(editingEmployee && (editingEmployee._id || editingEmployee.id));

    const defaultValues = useMemo(() => {
        if (editingEmployee && (editingEmployee._id || editingEmployee.id)) {
            return {
                name: editingEmployee.name || "",
                employeeType: matchEnum(editingEmployee.employeeType, EMPLOYEE_TYPES, "Worker"),
                gender: matchEnum(editingEmployee.gender, GENDERS, ""),
                qualification: matchEnum(editingEmployee.qualification, QUALIFICATIONS, ""),
                nationality: matchEnum(editingEmployee.nationality, ["Indian"], "Indian"),
                language: matchEnum(editingEmployee.language, LANGUAGES, ""),
                perDay: editingEmployee.employeeType === "Cleaner" ? 0 : (Number(editingEmployee.perDay) || 0),
                advancedAmount: Number(editingEmployee.advancedAmount) || 0,
                contact: editingEmployee.contact || "",
                adharNo: editingEmployee.adharNo || "",
                panNo: editingEmployee.panNo || "",
                contactAddress: editingEmployee.contactAddress || "",
                permanentAddress: editingEmployee.permanentAddress || "",
            };
        }
        return DEFAULT_FORM_VALUES;
    }, [editingEmployee]);

    const {
        register,
        handleSubmit,
        control,
        setValue,
        watch,
        reset,
        clearErrors,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(employeeRegisterSchema),
        defaultValues,
        values: defaultValues,
        mode: "all",
    });

    const employeeTypeValue = watch("employeeType");
    const contactAddressValue = watch("contactAddress");

    // Prepopulate form when in edit mode
    useEffect(() => {
        reset(defaultValues);
    }, [defaultValues, reset]);

    const handleCopyAddress = () => {
        if (contactAddressValue) {
            setValue("permanentAddress", contactAddressValue, {
                shouldValidate: true,
                shouldDirty: true,
            });
            clearErrors("permanentAddress");
        }
    };

    const handleFieldChange = (fieldName, fieldObj) => (event) => {
        if (errors[fieldName]) clearErrors(fieldName);
        fieldObj.onChange(event);
    };

    const onSubmit = async (values) => {
        try {
            // Clean up perDay if employee is a Cleaner
            const payload = { ...values };
            if (payload.employeeType === "Cleaner") {
                delete payload.perDay;
            }

            if (isEditMode) {
                const id = editingEmployee._id || editingEmployee.id;
                await updateEmployee(id, payload);
                toast.success("Employee updated", {
                    description: `${values.name} details have been updated.`,
                });
                setEditingEmployee(null);
            } else {
                await addEmployee(payload);
                toast.success("Employee created", {
                    description: `${values.name} has been added to the system.`,
                });
            }
            onSuccess();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Something went wrong", { description: message });
        }
    };

    const handleReset = () => {
        if (isEditMode && editingEmployee) {
            reset({
                name: editingEmployee.name || "",
                employeeType: matchEnum(editingEmployee.employeeType, EMPLOYEE_TYPES, "Worker"),
                gender: matchEnum(editingEmployee.gender, GENDERS, ""),
                qualification: matchEnum(editingEmployee.qualification, QUALIFICATIONS, ""),
                nationality: matchEnum(editingEmployee.nationality, ["Indian"], "Indian"),
                language: matchEnum(editingEmployee.language, LANGUAGES, ""),
                perDay: Number(editingEmployee.perDay) || 0,
                advancedAmount: Number(editingEmployee.advancedAmount) || 0,
                contact: editingEmployee.contact || "",
                adharNo: editingEmployee.adharNo || "",
                panNo: editingEmployee.panNo || "",
                contactAddress: editingEmployee.contactAddress || "",
                permanentAddress: editingEmployee.permanentAddress || "",
            });
        } else {
            reset(DEFAULT_FORM_VALUES);
        }
        clearErrors();
        toast.info("Form fields have been reset");
    };

    const nameField = register("name");
    const contactField = register("contact");
    const adharNoField = register("adharNo");
    const panNoField = register("panNo");
    const perDayField = register("perDay", { valueAsNumber: true });
    const advancedAmountField = register("advancedAmount", { valueAsNumber: true });
    const contactAddressField = register("contactAddress");
    const permanentAddressField = register("permanentAddress");

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pb-8" noValidate>
            <FormHeader
                title={isEditMode ? `Edit Profile: ${editingEmployee?.name || "Employee"}` : "New Employee Registration"}
                description={
                    isEditMode
                        ? "Modify personal details, daily wage structures, and address information."
                        : "Enter complete staff profile information to onboard and activate wages."
                }
                actions={
                    <Button type="button" variant="outline" size="sm" onClick={onCancel} className="cursor-pointer">
                        <HiOutlineArrowLeft className="size-3.5" />
                        <span>Cancel & Back</span>
                    </Button>
                }
            />

            <FormSection title="Role & Employment Category">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Employee Type */}
                    <div>
                        <FormLabel required>
                            Employee Type
                        </FormLabel>
                        <Controller
                            name="employeeType"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    value={field.value || undefined}
                                    onValueChange={(val) => {
                                        clearErrors("employeeType");
                                        field.onChange(val);
                                    }}
                                >
                                    <SelectTrigger className={errors.employeeType ? "border-destructive" : ""}>
                                        <SelectValue placeholder="Select Type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {EMPLOYEE_TYPES.map((type) => (
                                            <SelectItem key={type} value={type}>
                                                {type}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.employeeType && (
                            <FieldError>
                                {errors.employeeType.message}
                            </FieldError>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            {employeeTypeValue === "Worker"
                                ? "Workers are compensated on daily shift wage (Per Day rate required)."
                                : "Cleaners are paid as a team for scrap cleaned (kg × rate) from Scrap Cleaning."}
                        </p>
                    </div>

                    {/* Full Name */}
                    <div className="sm:col-span-2">
                        <FormLabel htmlFor="name" required>
                            Full Name
                        </FormLabel>
                        <Input
                            id="name"
                            type="text"
                            placeholder="e.g. Ramesh Shankar Patil"
                            {...nameField}
                            onChange={handleFieldChange("name", nameField)}
                            className={errors.name ? "border-destructive focus-visible:ring-destructive/20" : ""}
                        />
                        {errors.name && (
                            <FieldError>
                                {errors.name.message}
                            </FieldError>
                        )}
                    </div>
                </div>
            </FormSection>

            <FormSection title="Personal Information">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Gender */}
                    <div>
                        <FormLabel required>
                            Gender
                        </FormLabel>
                        <Controller
                            name="gender"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    value={field.value || undefined}
                                    onValueChange={(val) => {
                                        clearErrors("gender");
                                        field.onChange(val);
                                    }}
                                >
                                    <SelectTrigger className={errors.gender ? "border-destructive" : ""}>
                                        <SelectValue placeholder="Select Gender" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {GENDERS.map((g) => (
                                            <SelectItem key={g} value={g}>
                                                {g}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.gender && (
                            <FieldError>
                                {errors.gender.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Qualification */}
                    <div>
                        <FormLabel required>
                            Qualification
                        </FormLabel>
                        <Controller
                            name="qualification"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    value={field.value || undefined}
                                    onValueChange={(val) => {
                                        clearErrors("qualification");
                                        field.onChange(val);
                                    }}
                                >
                                    <SelectTrigger className={errors.qualification ? "border-destructive" : ""}>
                                        <SelectValue placeholder="Select Qualification" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {QUALIFICATIONS.map((q) => (
                                            <SelectItem key={q} value={q}>
                                                {q}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.qualification && (
                            <FieldError>
                                {errors.qualification.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Language */}
                    <div>
                        <FormLabel required>
                            Primary Language
                        </FormLabel>
                        <Controller
                            name="language"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    value={field.value || undefined}
                                    onValueChange={(val) => {
                                        clearErrors("language");
                                        field.onChange(val);
                                    }}
                                >
                                    <SelectTrigger className={errors.language ? "border-destructive" : ""}>
                                        <SelectValue placeholder="Select Language" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {LANGUAGES.map((l) => (
                                            <SelectItem key={l} value={l}>
                                                {l}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.language && (
                            <FieldError>
                                {errors.language.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Nationality */}
                    <div>
                        <FormLabel required>
                            Nationality
                        </FormLabel>
                        <Controller
                            name="nationality"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    value={field.value || "Indian"}
                                    onValueChange={(val) => {
                                        clearErrors("nationality");
                                        field.onChange(val);
                                    }}
                                >
                                    <SelectTrigger className={errors.nationality ? "border-destructive" : ""}>
                                        <SelectValue placeholder="Select Nationality" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Indian">Indian</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.nationality && (
                            <FieldError>
                                {errors.nationality.message}
                            </FieldError>
                        )}
                    </div>
                </div>
            </FormSection>

            <FormSection title="Identification & Contact">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Contact Number */}
                    <div>
                        <FormLabel htmlFor="contact" required>
                            Mobile Number
                        </FormLabel>
                        <div className="relative">
                            <HiOutlinePhone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="contact"
                                type="text"
                                maxLength={10}
                                placeholder="10-digit mobile"
                                {...contactField}
                                onChange={handleFieldChange("contact", contactField)}
                                className={`pl-9.5 ${errors.contact ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.contact && (
                            <FieldError>
                                {errors.contact.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Aadhaar Number */}
                    <div>
                        <FormLabel htmlFor="adharNo" required>
                            Aadhaar Card Number
                        </FormLabel>
                        <div className="relative">
                            <HiOutlineIdentification className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="adharNo"
                                type="text"
                                maxLength={12}
                                placeholder="12-digit Aadhaar number"
                                {...adharNoField}
                                onChange={handleFieldChange("adharNo", adharNoField)}
                                className={`pl-9.5 ${errors.adharNo ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.adharNo && (
                            <FieldError>
                                {errors.adharNo.message}
                            </FieldError>
                        )}
                    </div>

                    {/* PAN Number */}
                    <div>
                        <FormLabel htmlFor="panNo" required>
                            PAN Card Number
                        </FormLabel>
                        <div className="relative">
                            <HiOutlineCreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="panNo"
                                type="text"
                                maxLength={10}
                                placeholder="e.g. ABCDE1234F"
                                {...panNoField}
                                onChange={(e) => {
                                    e.target.value = e.target.value.toUpperCase();
                                    handleFieldChange("panNo", panNoField)(e);
                                }}
                                className={`pl-9.5 uppercase ${errors.panNo ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.panNo && (
                            <FieldError>
                                {errors.panNo.message}
                            </FieldError>
                        )}
                    </div>
                </div>
            </FormSection>

            <FormSection title="Compensation & Advance Financials">

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Per Day Wage (Conditional on Worker) */}
                    <div>
                        <FormLabel htmlFor="perDay">
                            Per Day Rate (₹) {employeeTypeValue === "Worker" && <span className="text-destructive">*</span>}
                        </FormLabel>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                                ₹
                            </span>
                            <Input
                                id="perDay"
                                type="text"
                                min="0"
                                placeholder={employeeTypeValue === "Worker" ? "e.g. 500.00" : "N/A for Cleaners"}
                                disabled={employeeTypeValue === "Cleaner"}
                                {...perDayField}
                                onChange={handleFieldChange("perDay", perDayField)}
                                className={`pl-7 ${employeeTypeValue === "Cleaner"
                                    ? "bg-muted/50 cursor-not-allowed text-muted-foreground"
                                    : errors.perDay
                                        ? "border-destructive focus-visible:ring-destructive/20"
                                        : ""
                                    }`}
                            />
                        </div>
                        {employeeTypeValue === "Cleaner" ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                Per day wage is not applicable for Cleaners (paid as a team from Scrap Cleaning).
                            </p>
                        ) : errors.perDay ? (
                            <FieldError>
                                {errors.perDay.message}
                            </FieldError>
                        ) : null}
                    </div>

                    {/* Advance: given once here at registration; later advances use "Give Advance" */}
                    <div>
                        <FormLabel htmlFor="advancedAmount" required>
                            {isEditMode ? "Advance Outstanding (₹)" : "Opening Advance (₹)"}
                        </FormLabel>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                                ₹
                            </span>
                            <Input
                                id="advancedAmount"
                                type="text"
                                min="0"
                                placeholder="0.00"
                                readOnly={isEditMode}
                                {...advancedAmountField}
                                onChange={handleFieldChange("advancedAmount", advancedAmountField)}
                                className={`pl-7 ${isEditMode ? "bg-muted/50 cursor-not-allowed text-muted-foreground" : errors.advancedAmount ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.advancedAmount ? (
                            <FieldError>
                                {errors.advancedAmount.message}
                            </FieldError>
                        ) : (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                {isEditMode
                                    ? "Read-only. To lend more, use Give Advance (banknote icon in the list, or the Advances tab)."
                                    : "Optional. Given now: deducted from the account and added to the receivable. Later advances: use Give Advance."}
                            </p>
                        )}
                    </div>
                </div>
            </FormSection>

            <FormSection
                title="Address Details"
                actions={
                    <button
                        type="button"
                        onClick={handleCopyAddress}
                        className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                    >
                        Copy Contact to Permanent Address
                    </button>
                }
            >

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Contact Address */}
                    <div>
                        <FormLabel htmlFor="contactAddress" required>
                            Contact / Local Address
                        </FormLabel>
                        <Textarea
                            id="contactAddress"
                            rows={3}
                            placeholder="Enter current local residential address (3-150 characters)"
                            {...contactAddressField}
                            onChange={handleFieldChange("contactAddress", contactAddressField)}
                            aria-invalid={Boolean(errors.contactAddress)}
                        />
                        {errors.contactAddress && (
                            <FieldError>
                                {errors.contactAddress.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Permanent Address */}
                    <div>
                        <FormLabel htmlFor="permanentAddress" required>
                            Permanent / Native Address
                        </FormLabel>
                        <Textarea
                            id="permanentAddress"
                            rows={3}
                            placeholder="Enter native permanent address (3-150 characters)"
                            {...permanentAddressField}
                            onChange={handleFieldChange("permanentAddress", permanentAddressField)}
                            aria-invalid={Boolean(errors.permanentAddress)}
                        />
                        {errors.permanentAddress && (
                            <FieldError>
                                {errors.permanentAddress.message}
                            </FieldError>
                        )}
                    </div>
                </div>
            </FormSection>

            <FormActions className="rounded-xl border border-border bg-card px-5 py-3.5 shadow-2xs sm:px-6">
                <Button type="button" variant="outline" onClick={handleReset} className="cursor-pointer px-4">
                    <HiOutlineArrowPath className="size-4" />
                    <span>Reset</span>
                </Button>
                <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                    {isSubmitting ? (
                        <>
                            <CgSpinner className="size-4 animate-spin" />
                            <span>{isEditMode ? "Updating..." : "Saving..."}</span>
                        </>
                    ) : (
                        <>
                            <HiOutlineCheck className="size-4" />
                            <span>{isEditMode ? "Update Employee" : "Save Employee"}</span>
                        </>
                    )}
                </Button>
            </FormActions>
        </form>
    );
};

// =========================================================================
// MAIN PAGE COMPONENT: EMPLOYEE TABS
// =========================================================================
const Employee = () => {
    const { employees, editingEmployee, setEditingEmployee } = useEmployee();
    // "list" | "advances" | "form"; /employees?tab=advances opens the Advances tab directly
    const [searchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState(searchParams.get("tab") === "advances" ? "advances" : "list");

    const isEditMode = Boolean(editingEmployee && (editingEmployee._id || editingEmployee.id));

    // When edit employee triggered from grid
    const handleEditFromGrid = useCallback(
        (employee) => {
            setEditingEmployee(employee);
            setActiveTab("form");
        },
        [setEditingEmployee]
    );


    // When form completes or cancelled
    const handleFormBack = useCallback(() => {
        setEditingEmployee(null);
        setActiveTab("list");
    }, [setEditingEmployee]);

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Employees Management"
                badge={`${employees.length} Staff`}
                description="Manage staff profiles, role classifications, daily wages, advances, and contact records."
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={(tab) => {
                            if (tab !== "form" && isEditMode) setEditingEmployee(null);
                            setActiveTab(tab);
                        }}
                        items={[
                            { value: "list", label: "Employees List", count: employees.length },
                            { value: "advances", label: "Advances" },
                            isEditMode
                                ? { value: "form", label: "Edit Employee", status: "Editing" }
                                : { value: "form", label: "Add Employee" },
                        ]}
                    />
                }
            />

            {/* Content Tabs */}
            {activeTab === "list" ? (
                <EmployeeDetails onEditEmployee={handleEditFromGrid} />
            ) : activeTab === "advances" ? (
                <EmployeeAdvances />
            ) : (
                <AddEmployeeForm
                    key={editingEmployee?._id || editingEmployee?.id || "create"}
                    onCancel={handleFormBack}
                    onSuccess={handleFormBack}
                />
            )}
        </div>
    );
};

export default Employee;
