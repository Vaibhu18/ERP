import { useState, useEffect, useMemo, useCallback } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
    HiOutlineUser,
    HiOutlinePhone,
    HiOutlineIdentification,
    HiOutlineCreditCard,
    HiOutlineCurrencyRupee,
    HiOutlineMapPin,
    HiOutlineArrowLeft,
    HiOutlineCheck,
    HiOutlineArrowPath,
    HiOutlineUsers,
    HiOutlinePlus,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineExclamationTriangle,
    HiOutlineBriefcase,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { useEmployee } from "../employeeContext";
import { exportToExcel } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { employeeRegisterSchema } from "@/validations/employee.schema";
import { EMPLOYEE_TYPES, GENDERS, LANGUAGES, QUALIFICATIONS } from "@/validations/constants";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
const EmployeeDetails = ({ onAddNew, onEditEmployee }) => {
    const {
        employees,
        isLoading,
        getEmployeeList,
        deleteEmployee,
        toggleStatus,
    } = useEmployee();

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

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
                toast.error(title, { description: message });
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
            toast.error(title, { description: message });
        }
    };

    // Confirm and execute delete
    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setIsDeleting(true);
        try {
            const id = deleteTarget._id || deleteTarget.id;
            await deleteEmployee(id);
            toast.success("Employee deleted successfully", {
                description: `${deleteTarget.name} has been removed.`,
            });
            setDeleteTarget(null);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        } finally {
            setIsDeleting(false);
        }
    };

    // Export to Excel using ExcelJS
    const handleExportExcel = async () => {
        if (!employees || employees.length === 0) {
            toast.error("No employee data to export.");
            return;
        }

        setIsExporting(true);
        try {
            const exportColumns = [
                { header: "#", key: "index", width: 8, formatter: (_, __, i) => i + 1 },
                { header: "Employee Name", key: "name", width: 25 },
                { header: "Type", key: "employeeType", width: 14 },
                { header: "Contact Number", key: "contact", width: 16 },
                { header: "Aadhaar Number", key: "adharNo", width: 18 },
                { header: "PAN Number", key: "panNo", width: 16 },
                { header: "Gender", key: "gender", width: 12 },
                { header: "Qualification", key: "qualification", width: 22 },
                { header: "Language", key: "language", width: 15 },
                { header: "Nationality", key: "nationality", width: 15 },
                {
                    header: "Per Day (₹)",
                    key: "perDay",
                    width: 15,
                    formatter: (val, row) => (row.employeeType === "Worker" && val !== undefined && val !== null ? `₹${Number(val).toLocaleString("en-IN")}` : "-"),
                },
                {
                    header: "Advance (₹)",
                    key: "advancedAmount",
                    width: 15,
                    formatter: (val) => (val !== undefined && val !== null ? `₹${Number(val).toLocaleString("en-IN")}` : "₹0"),
                },
                {
                    header: "Status",
                    key: "isActive",
                    width: 12,
                    formatter: (val) => (val !== false ? "Active" : "Inactive"),
                },
                { header: "Contact Address", key: "contactAddress", width: 35 },
                { header: "Permanent Address", key: "permanentAddress", width: 35 },
                {
                    header: "Joined Date",
                    key: "createdAt",
                    width: 16,
                    formatter: (val) => (val ? new Date(val).toLocaleDateString("en-IN") : "-"),
                },
            ];

            await exportToExcel({
                data: employees,
                columns: exportColumns,
                fileName: `Swara_Employees_${new Date().toISOString().slice(0, 10)}.xlsx`,
                sheetName: "Employees",
                title: "SWARA ENTERPRISES - EMPLOYEES DIRECTORY",
            });

            toast.success("Excel file exported successfully!");
        } catch (err) {
            toast.error("Export Failed", {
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
                width: 110,
                minWidth: 100,
                maxWidth: 120,
                sortable: false,
                filter: false,
                suppressMenu: true,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const row = params.data;
                    if (!row) return null;
                    return (
                        <div className="flex items-center gap-1 h-full">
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

                        {/* Row 2 on mobile: Add Employee takes full width */}
                        <Button
                            type="button"
                            size="sm"
                            onClick={onAddNew}
                            className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                        >
                            <HiOutlinePlus className="w-4 h-4" />
                            <span>Add Employee</span>
                        </Button>
                    </div>
                }
            />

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
                toast.success("Employee updated successfully!", {
                    description: `${values.name} details have been updated.`,
                });
                setEditingEmployee(null);
            } else {
                await addEmployee(payload);
                toast.success("Employee created successfully!", {
                    description: `${values.name} has been added to the system.`,
                });
            }
            onSuccess();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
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
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 pb-8" noValidate>
            {/* Form Banner Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-border/70 bg-card/60">
                <div>
                    <h2 className="text-base font-bold text-foreground">
                        {isEditMode ? `Edit Profile: ${editingEmployee?.name || "Employee"}` : "New Employee Registration"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        {isEditMode
                            ? "Modify personal details, daily wage structures, and address information."
                            : "Enter complete staff profile information to onboard and activate wages."}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onCancel}
                        className="h-8 px-3 text-xs gap-1.5 cursor-pointer"
                    >
                        <HiOutlineArrowLeft className="w-3.5 h-3.5" />
                        <span>Cancel & Back</span>
                    </Button>
                </div>
            </div>

            {/* Section 1: Employment & Role Classification */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                    <HiOutlineBriefcase className="w-4 h-4 text-primary" />
                    <span>Role & Employment Category</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Employee Type */}
                    <div>
                        <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Employee Type <span className="text-red-500">*</span>
                        </label>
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
                                    <SelectTrigger className={errors.employeeType ? "border-red-500" : ""}>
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
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.employeeType.message}
                            </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            {employeeTypeValue === "Worker"
                                ? "Workers are compensated on daily shift wage (Per Day rate required)."
                                : "Cleaners are compensated via monthly fixed payroll."}
                        </p>
                    </div>

                    {/* Full Name */}
                    <div className="sm:col-span-2">
                        <label htmlFor="name" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Full Name <span className="text-red-500">*</span>
                        </label>
                        <Input
                            id="name"
                            type="text"
                            placeholder="e.g. Ramesh Shankar Patil"
                            {...nameField}
                            onChange={handleFieldChange("name", nameField)}
                            className={errors.name ? "border-red-500 focus-visible:ring-red-500/20" : ""}
                        />
                        {errors.name && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.name.message}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Section 2: Personal & Demographic Info */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                    <HiOutlineUser className="w-4 h-4 text-primary" />
                    <span>Personal Information</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Gender */}
                    <div>
                        <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Gender <span className="text-red-500">*</span>
                        </label>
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
                                    <SelectTrigger className={errors.gender ? "border-red-500" : ""}>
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
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.gender.message}
                            </p>
                        )}
                    </div>

                    {/* Qualification */}
                    <div>
                        <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Qualification <span className="text-red-500">*</span>
                        </label>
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
                                    <SelectTrigger className={errors.qualification ? "border-red-500" : ""}>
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
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.qualification.message}
                            </p>
                        )}
                    </div>

                    {/* Language */}
                    <div>
                        <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Primary Language <span className="text-red-500">*</span>
                        </label>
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
                                    <SelectTrigger className={errors.language ? "border-red-500" : ""}>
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
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.language.message}
                            </p>
                        )}
                    </div>

                    {/* Nationality */}
                    <div>
                        <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Nationality <span className="text-red-500">*</span>
                        </label>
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
                                    <SelectTrigger className={errors.nationality ? "border-red-500" : ""}>
                                        <SelectValue placeholder="Select Nationality" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Indian">Indian</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.nationality && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.nationality.message}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Section 3: Contact & Identification Documents */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                    <HiOutlineIdentification className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <span>Identification & Contact</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Contact Number */}
                    <div>
                        <label htmlFor="contact" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Mobile Number <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <HiOutlinePhone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="contact"
                                type="text"
                                maxLength={10}
                                placeholder="10-digit mobile"
                                {...contactField}
                                onChange={handleFieldChange("contact", contactField)}
                                className={`pl-9.5 ${errors.contact ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.contact && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.contact.message}
                            </p>
                        )}
                    </div>

                    {/* Aadhaar Number */}
                    <div>
                        <label htmlFor="adharNo" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Aadhaar Card Number <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <HiOutlineIdentification className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="adharNo"
                                type="text"
                                maxLength={12}
                                placeholder="12-digit Aadhaar number"
                                {...adharNoField}
                                onChange={handleFieldChange("adharNo", adharNoField)}
                                className={`pl-9.5 ${errors.adharNo ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.adharNo && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.adharNo.message}
                            </p>
                        )}
                    </div>

                    {/* PAN Number */}
                    <div>
                        <label htmlFor="panNo" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            PAN Card Number <span className="text-red-500">*</span>
                        </label>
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
                                className={`pl-9.5 uppercase ${errors.panNo ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.panNo && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.panNo.message}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Section 4: Wages & Financials */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                    <HiOutlineCurrencyRupee className="w-4 h-4 text-primary" />
                    <span>Compensation & Advance Financials</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Per Day Wage (Conditional on Worker) */}
                    <div>
                        <label htmlFor="perDay" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Per Day Rate (₹) {employeeTypeValue === "Worker" && <span className="text-red-500">*</span>}
                        </label>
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
                                        ? "border-red-500 focus-visible:ring-red-500/20"
                                        : ""
                                    }`}
                            />
                        </div>
                        {employeeTypeValue === "Cleaner" ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                Per day wage is not applicable for Cleaners (Handled via fixed monthly payroll).
                            </p>
                        ) : errors.perDay ? (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.perDay.message}
                            </p>
                        ) : null}
                    </div>

                    {/* Initial Advance Balance */}
                    <div>
                        <label htmlFor="advancedAmount" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Initial Advance Balance (₹) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                                ₹
                            </span>
                            <Input
                                id="advancedAmount"
                                type="text"
                                min="0"
                                placeholder="0.00"
                                {...advancedAmountField}
                                onChange={handleFieldChange("advancedAmount", advancedAmountField)}
                                className={`pl-7 ${errors.advancedAmount ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.advancedAmount && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.advancedAmount.message}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Section 5: Address Information */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                        <HiOutlineMapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>Address Details</span>
                    </div>
                    <button
                        type="button"
                        onClick={handleCopyAddress}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer flex items-center gap-1"
                    >
                        Copy Contact to Permanent Address
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Contact Address */}
                    <div>
                        <label htmlFor="contactAddress" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Contact / Local Address <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            id="contactAddress"
                            rows={3}
                            placeholder="Enter current local residential address (3-150 characters)"
                            {...contactAddressField}
                            onChange={handleFieldChange("contactAddress", contactAddressField)}
                            className={`w-full rounded-md border bg-transparent p-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring resize-none dark:bg-input/30 ${errors.contactAddress ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-input"
                                }`}
                        />
                        {errors.contactAddress && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.contactAddress.message}
                            </p>
                        )}
                    </div>

                    {/* Permanent Address */}
                    <div>
                        <label htmlFor="permanentAddress" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Permanent / Native Address <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            id="permanentAddress"
                            rows={3}
                            placeholder="Enter native permanent address (3-150 characters)"
                            {...permanentAddressField}
                            onChange={handleFieldChange("permanentAddress", permanentAddressField)}
                            className={`w-full rounded-md border bg-transparent p-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring resize-none dark:bg-input/30 ${errors.permanentAddress ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-input"
                                }`}
                        />
                        {errors.permanentAddress && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.permanentAddress.message}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                    type="button"
                    variant="outline"
                    onClick={handleReset}
                    className="h-10 px-4 text-xs font-semibold cursor-pointer gap-1.5"
                >
                    <HiOutlineArrowPath className="w-4 h-4" />
                    <span>Reset</span>
                </Button>

                <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-10 px-6 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer gap-2 disabled:opacity-60"
                >
                    {isSubmitting ? (
                        <>
                            <CgSpinner className="w-4 h-4 animate-spin" />
                            <span>{isEditMode ? "Updating..." : "Saving..."}</span>
                        </>
                    ) : (
                        <>
                            <HiOutlineCheck className="w-4 h-4" />
                            <span>{isEditMode ? "Update Employee" : "Save Employee"}</span>
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
};

// =========================================================================
// MAIN PAGE COMPONENT: EMPLOYEE TABS
// =========================================================================
const Employee = () => {
    const { employees, editingEmployee, setEditingEmployee } = useEmployee();
    const [activeTab, setActiveTab] = useState("list"); // "list" | "form"

    const isEditMode = Boolean(editingEmployee && (editingEmployee._id || editingEmployee.id));

    // When edit employee triggered from grid
    const handleEditFromGrid = useCallback(
        (employee) => {
            setEditingEmployee(employee);
            setActiveTab("form");
        },
        [setEditingEmployee]
    );

    // When Add New clicked
    const handleAddNew = useCallback(() => {
        setEditingEmployee(null);
        setActiveTab("form");
    }, [setEditingEmployee]);

    // When form completes or cancelled
    const handleFormBack = useCallback(() => {
        setEditingEmployee(null);
        setActiveTab("list");
    }, [setEditingEmployee]);

    return (
        <div className="w-full space-y-4 p-1 min-h-[500px]">
            {/* Top Navigation & Segmented Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border/60">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
                        <HiOutlineUsers className="size-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
                            <span>Employees Management</span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                {employees.length} Staff
                            </span>
                        </h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Manage staff profiles, role classifications, daily wages, and contact records.
                        </p>
                    </div>
                </div>

                {/* Segmented Pill Tabs */}
                <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border/60 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => {
                            if (isEditMode) setEditingEmployee(null);
                            setActiveTab("list");
                        }}
                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeTab === "list"
                            ? "bg-background text-foreground shadow-xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineUsers className="w-4 h-4 text-primary" />
                        <span>Employees List</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab("form")}
                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeTab === "form"
                            ? "bg-background text-foreground shadow-xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        {isEditMode ? (
                            <>
                                <HiOutlinePencilSquare className="w-4 h-4 text-amber-500" />
                                <span>Edit Employee</span>
                                <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                            </>
                        ) : (
                            <>
                                <HiOutlinePlus className="w-4 h-4 text-primary" />
                                <span>Add Employee</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Content Tabs */}
            {activeTab === "list" ? (
                <EmployeeDetails onAddNew={handleAddNew} onEditEmployee={handleEditFromGrid} />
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
