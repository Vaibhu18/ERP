import { useState, useEffect, useMemo, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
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
    HiOutlineBuildingOffice2,
    HiOutlineArrowDownCircle,
    HiOutlineArrowUpCircle,
    HiOutlineUserGroup,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { useCustomer } from "../customerContext";
import { exportToExcel } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { customerRegisterSchema } from "@/validations/customer.schema";
import { CUSTOMER_TYPE } from "@/validations/constants";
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
    customerType: "Farmer",
    farmerName: "",
    companyName: "",
    ownerName: "",
    gstin: "",
    contact: "",
    address: "",
    receivableAmount: 0,
    payableAmount: 0,
};

// =========================================================================
// CENTRAL KPI METRICS CARDS
// =========================================================================
const CustomerKpiCards = ({ customers }) => {
    const stats = useMemo(() => {
        const total = customers.length;
        const active = customers.filter((c) => c.isActive !== false).length;
        const farmers = customers.filter((c) => c.customerType === "Farmer");
        const parties = customers.filter((c) => c.customerType === "Party");

        const farmersCount = farmers.length;
        const activeFarmers = farmers.filter((c) => c.isActive !== false).length;

        const partiesCount = parties.length;
        const activeParties = parties.filter((c) => c.isActive !== false).length;

        const totalReceivable = customers.reduce(
            (acc, curr) => acc + Number(curr.receivableAmount || 0),
            0
        );
        const totalPayable = customers.reduce(
            (acc, curr) => acc + Number(curr.payableAmount || 0),
            0
        );

        return {
            total,
            active,
            farmersCount,
            activeFarmers,
            partiesCount,
            activeParties,
            totalReceivable,
            totalPayable,
        };
    }, [customers]);

    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 lg:gap-4">
            {/* 1. Active Customers */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between group hover:border-violet-500/40 transition-colors">
                <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Active Customers
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                        {stats.active}{" "}
                        <span className="text-xs font-normal text-muted-foreground">/ {stats.total}</span>
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                        <span>{stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0}% Active rate</span>
                    </div>
                </div>
                <div className="size-10 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <HiOutlineUsers className="size-5" />
                </div>
            </div>

            {/* 2. Farmers */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between group hover:border-emerald-500/40 transition-colors">
                <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Farmers
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                        {stats.farmersCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                        {stats.activeFarmers} Active producers
                    </p>
                </div>
                <div className="size-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <HiOutlineUser className="size-5" />
                </div>
            </div>

            {/* 3. Parties */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between group hover:border-blue-500/40 transition-colors">
                <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Parties (B2B)
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                        {stats.partiesCount}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                        {stats.activeParties} Active clients
                    </p>
                </div>
                <div className="size-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <HiOutlineBuildingOffice2 className="size-5" />
                </div>
            </div>

            {/* 4. Receivable Amount */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between group hover:border-amber-500/40 transition-colors">
                <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Receivable
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-amber-600 dark:text-amber-400 tracking-tight truncate">
                        ₹{stats.totalReceivable.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <HiOutlineArrowDownCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Dues to collect</span>
                    </p>
                </div>
                <div className="size-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <HiOutlineCurrencyRupee className="size-5" />
                </div>
            </div>

            {/* 5. Payable Amount */}
            <div className="col-span-2 sm:col-span-1 bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-xs flex items-center justify-between group hover:border-rose-500/40 transition-colors">
                <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Payable
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-rose-600 dark:text-rose-400 tracking-tight truncate">
                        ₹{stats.totalPayable.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <HiOutlineArrowUpCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span>Dues to disburse</span>
                    </p>
                </div>
                <div className="size-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <HiOutlineCurrencyRupee className="size-5" />
                </div>
            </div>
        </div>
    );
};

// =========================================================================
// TAB: CUSTOMER TABLE (FARMERS / PARTIES DETAILS)
// =========================================================================
const CustomerList = ({ customerTypeFilter, onAddNew, onEditCustomer }) => {
    const {
        customers,
        isLoading,
        getCustomerList,
        deleteCustomer,
        toggleStatus,
    } = useCustomer();

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    // Filter rowData based on customerType
    const rowData = useMemo(() => {
        if (!customerTypeFilter) return customers;
        return customers.filter((c) => c.customerType === customerTypeFilter);
    }, [customers, customerTypeFilter]);

    // Toggle active status action
    const handleToggleStatus = useCallback(
        async (customer) => {
            const id = customer._id || customer.id;
            const newStatus = customer.isActive === false ? "Active" : "Inactive";
            const name = customer.farmerName || customer.companyName || "Customer";
            try {
                await toggleStatus(id);
                toast.success(`Customer marked as ${newStatus}`, {
                    description: `${name} is now ${newStatus.toLowerCase()}.`,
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
            await getCustomerList();
            toast.success(`${customerTypeFilter || "Customer"} directory refreshed`);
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
            const name = deleteTarget.farmerName || deleteTarget.companyName || "Customer";
            await deleteCustomer(id);
            toast.success("Customer deleted successfully", {
                description: `${name} has been removed.`,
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
        if (!rowData || rowData.length === 0) {
            toast.error("No data available to export.");
            return;
        }

        setIsExporting(true);
        try {
            const isFarmer = customerTypeFilter === "Farmer";
            const exportColumns = [
                { header: "#", key: "index", width: 8, formatter: (_, __, i) => i + 1 },
                ...(isFarmer
                    ? [{ header: "Farmer Name", key: "farmerName", width: 28 }]
                    : [
                        { header: "Company Name", key: "companyName", width: 28 },
                        { header: "Owner / Contact Person", key: "ownerName", width: 24 },
                        { header: "GSTIN", key: "gstin", width: 18 },
                    ]),
                { header: "Contact Number", key: "contact", width: 16 },
                { header: "Address", key: "address", width: 35 },
                {
                    header: "Receivable (₹)",
                    key: "receivableAmount",
                    width: 16,
                    formatter: (val) =>
                        val !== undefined && val !== null
                            ? `₹${Number(val).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
                            : "₹0.00",
                },
                {
                    header: "Payable (₹)",
                    key: "payableAmount",
                    width: 16,
                    formatter: (val) =>
                        val !== undefined && val !== null
                            ? `₹${Number(val).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
                            : "₹0.00",
                },
                {
                    header: "Status",
                    key: "isActive",
                    width: 12,
                    formatter: (val) => (val !== false ? "Active" : "Inactive"),
                },
                {
                    header: "Joined Date",
                    key: "createdAt",
                    width: 16,
                    formatter: (val) => (val ? new Date(val).toLocaleDateString("en-IN") : "-"),
                },
            ];

            const titlePrefix = customerTypeFilter ? customerTypeFilter.toUpperCase() + "S" : "CUSTOMERS";
            await exportToExcel({
                data: rowData,
                columns: exportColumns,
                fileName: `Swara_${titlePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
                sheetName: titlePrefix,
                title: `SWARA ENTERPRISES - ${titlePrefix} DIRECTORY`,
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
    const columnDefs = useMemo(() => {
        const isFarmer = customerTypeFilter === "Farmer";
        return [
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
                cellClass: "font-semibold font-mono text-muted-foreground justify-center text-center",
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
                                onClick={() => onEditCustomer(row)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary hover:text-primary/80 transition-colors cursor-pointer"
                                title="Edit Customer"
                                aria-label="Edit Customer"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
                                className="p-1.5 rounded-md hover:bg-red-500/10 text-red-600 dark:text-red-400 hover:text-red-700 transition-colors cursor-pointer"
                                title="Delete Customer"
                                aria-label="Delete Customer"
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
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer select-none active:scale-95 ${active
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

            // Name (Farmer Name or Company Name)
            {
                headerName: isFarmer ? "Farmer Name" : "Company Name",
                field: isFarmer ? "farmerName" : "companyName",
                minWidth: 180,
                flex: 1,
                cellClass: "font-semibold text-foreground",
            },

            // If Party: Owner Name
            ...(!isFarmer
                ? [
                    {
                        headerName: "Owner / Contact",
                        field: "ownerName",
                        minWidth: 160,
                        cellClass: "text-foreground/90",
                    },
                    {
                        headerName: "GSTIN",
                        field: "gstin",
                        width: 165,
                        headerClass: "ag-header-center",
                        cellClass: "text-xs tracking-wider text-center",
                        valueFormatter: (params) => params.value || "-",
                    },
                ]
                : []),

            // Contact
            {
                headerName: "Contact",
                field: "contact",
                width: 150,
                cellClass: "text-xs tracking-wider text-center",
                headerClass: "ag-header-center",
            },

            // Receivable (₹)
            {
                headerName: "Receivable (₹)",
                field: "receivableAmount",
                width: 140,
                cellClass: "text-xs font-semibold text-amber-600 dark:text-amber-400 tracking-wider text-center",
                headerClass: "ag-header-center",
                valueFormatter: (params) => {
                    const val = params.value;
                    return val !== undefined && val !== null ? `${Number(val).toLocaleString("en-IN")}` : "0";
                },
            },

            // Payable (₹)
            {
                headerName: "Payable (₹)",
                field: "payableAmount",
                width: 140,
                cellClass: "text-xs font-semibold text-rose-600 dark:text-rose-400 tracking-wider text-center",
                headerClass: "ag-header-center",
                valueFormatter: (params) => {
                    const val = params.value;
                    return val !== undefined && val !== null ? `${Number(val).toLocaleString("en-IN")}` : "0";
                },
            },

            // Address
            {
                headerName: "Address",
                field: "address",
                minWidth: 220,
                tooltipField: "address",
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
        ];
    }, [customerTypeFilter, handleToggleStatus, onEditCustomer]);

    const titleLabel = customerTypeFilter === "Farmer" ? "Farmer" : customerTypeFilter === "Party" ? "Party" : "Customer";

    return (
        <div className="w-full space-y-3">
            {/* Grid Table with integrated Toolbar */}
            <AgGridTable
                rowData={rowData}
                columnDefs={columnDefs}
                isLoading={isLoading}
                searchPlaceholder={`Search ${titleLabel.toLowerCase()}s by name, contact, address...`}
                enableSearch={true}
                enableExport={false}
                pagination={true}
                pageSize={15}
                pageSizeOptions={[10, 15, 25, 50, 100]}
                height="calc(100vh - 320px)"
                noRowsMessage={`No ${titleLabel.toLowerCase()} records found. Click 'Add ${titleLabel}' to register.`}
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
                                disabled={isExporting || rowData.length === 0}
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

                        {/* Row 2 on mobile: Add button */}
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => onAddNew(customerTypeFilter)}
                            className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                        >
                            <HiOutlinePlus className="w-4 h-4" />
                            <span>Add {titleLabel}</span>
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
                            <AlertDialogTitle>Delete {titleLabel} Confirmation</AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="pt-2">
                            Are you sure you want to delete{" "}
                            <span className="font-semibold text-foreground">
                                {deleteTarget?.farmerName || deleteTarget?.companyName || "this customer"}
                            </span>?
                            This action will soft-delete the record from active operational ledgers.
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
                                <span>Delete {titleLabel}</span>
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

// =========================================================================
// TAB 3: ADD / EDIT CUSTOMER FORM (MATCHING EMPLOYEE FORM DESIGN)
// =========================================================================
const AddCustomerForm = ({ onCancel, onSuccess, initialCustomerType = "Farmer" }) => {
    const {
        addCustomer,
        updateCustomer,
        editingCustomer,
        setEditingCustomer,
    } = useCustomer();

    const isEditMode = Boolean(editingCustomer && (editingCustomer._id || editingCustomer.id));

    const defaultValues = useMemo(() => {
        if (editingCustomer && (editingCustomer._id || editingCustomer.id)) {
            return {
                customerType: matchEnum(editingCustomer.customerType, CUSTOMER_TYPE, "Farmer"),
                farmerName: editingCustomer.farmerName || "",
                companyName: editingCustomer.companyName || "",
                ownerName: editingCustomer.ownerName || "",
                gstin: editingCustomer.gstin || "",
                contact: editingCustomer.contact || "",
                address: editingCustomer.address || "",
                receivableAmount: Number(editingCustomer.receivableAmount) || 0,
                payableAmount: Number(editingCustomer.payableAmount) || 0,
            };
        }
        return {
            ...DEFAULT_FORM_VALUES,
            customerType: initialCustomerType === "Party" ? "Party" : "Farmer",
        };
    }, [editingCustomer, initialCustomerType]);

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
        resolver: zodResolver(customerRegisterSchema),
        defaultValues,
        values: defaultValues,
        mode: "all",
    });

    const customerTypeValue = watch("customerType");

    // Prepopulate form when in edit mode
    useEffect(() => {
        reset(defaultValues);
    }, [defaultValues, reset]);

    const handleFieldChange = (fieldName, fieldObj) => (event) => {
        if (errors[fieldName]) clearErrors(fieldName);
        fieldObj.onChange(event);
    };

    const onSubmit = async (values) => {
        try {
            const payload = {
                customerType: values.customerType,
                contact: values.contact?.trim(),
                address: values.address?.trim(),
                receivableAmount: Number(values.receivableAmount) || 0,
                payableAmount: Number(values.payableAmount) || 0,
            };

            if (values.customerType === "Farmer") {
                payload.farmerName = values.farmerName?.trim();
            } else {
                payload.companyName = values.companyName?.trim();
                payload.ownerName = values.ownerName?.trim();
                payload.gstin = values.gstin?.trim().toUpperCase();
            }

            if (isEditMode) {
                const id = editingCustomer._id || editingCustomer.id;
                await updateCustomer(id, payload);
                toast.success("Customer updated successfully!", {
                    description: `${payload.farmerName || payload.companyName} details have been updated.`,
                });
                setEditingCustomer(null);
            } else {
                await addCustomer(payload);
                toast.success("Customer created successfully!", {
                    description: `${payload.farmerName || payload.companyName} has been added to the system.`,
                });
            }
            onSuccess(payload.customerType);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        }
    };

    const handleReset = () => {
        if (isEditMode && editingCustomer) {
            reset({
                customerType: matchEnum(editingCustomer.customerType, CUSTOMER_TYPE, "Farmer"),
                farmerName: editingCustomer.farmerName || "",
                companyName: editingCustomer.companyName || "",
                ownerName: editingCustomer.ownerName || "",
                gstin: editingCustomer.gstin || "",
                contact: editingCustomer.contact || "",
                address: editingCustomer.address || "",
                receivableAmount: Number(editingCustomer.receivableAmount) || 0,
                payableAmount: Number(editingCustomer.payableAmount) || 0,
            });
        } else {
            reset({
                ...DEFAULT_FORM_VALUES,
                customerType: initialCustomerType === "Party" ? "Party" : "Farmer",
            });
        }
        clearErrors();
        toast.info("Form fields have been reset");
    };

    const farmerNameField = register("farmerName");
    const companyNameField = register("companyName");
    const ownerNameField = register("ownerName");
    const gstinField = register("gstin");
    const contactField = register("contact");
    const addressField = register("address");
    const receivableAmountField = register("receivableAmount", { valueAsNumber: true });
    const payableAmountField = register("payableAmount", { valueAsNumber: true });

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 pb-8" noValidate>
            {/* Form Banner Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-border/70 bg-card/60">
                <div>
                    <h2 className="text-base font-bold text-foreground">
                        {isEditMode
                            ? `Edit Profile: ${editingCustomer?.farmerName || editingCustomer?.companyName || "Customer"}`
                            : `New ${customerTypeValue || "Customer"} Registration`}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        {isEditMode
                            ? "Modify customer credentials, billing address, and financial opening balances."
                            : "Enter complete profile information to onboard and activate customer account."}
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

            {/* Section 1: Customer Classification & Role */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                    <HiOutlineBriefcase className="w-4 h-4 text-primary" />
                    <span>Role & Customer Category</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Customer Type */}
                    <div>
                        <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Customer Type <span className="text-red-500">*</span>
                        </label>
                        <Controller
                            name="customerType"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    value={field.value || undefined}
                                    onValueChange={(val) => {
                                        clearErrors("customerType");
                                        field.onChange(val);
                                    }}
                                    disabled={isEditMode}
                                >
                                    <SelectTrigger className={errors.customerType ? "border-red-500" : ""}>
                                        <SelectValue placeholder="Select Type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CUSTOMER_TYPE.map((type) => (
                                            <SelectItem key={type} value={type}>
                                                {type === "Farmer" ? "Farmer" : "Party"}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.customerType && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.customerType.message}
                            </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            {customerTypeValue === "Farmer"
                                ? "Farmers are direct agricultural producers with individual farmer accounts."
                                : "Parties are commercial or corporate dealers with GST credentials."}
                        </p>
                    </div>

                    {/* Farmer Name */}
                    {customerTypeValue === "Farmer" && (
                        <div className="sm:col-span-2">
                            <label htmlFor="farmerName" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                Farmer Full Name <span className="text-red-500">*</span>
                            </label>
                            <Input
                                id="farmerName"
                                type="text"
                                placeholder="e.g. Ramesh Shankar Patil"
                                {...farmerNameField}
                                onChange={handleFieldChange("farmerName", farmerNameField)}
                                className={errors.farmerName ? "border-red-500 focus-visible:ring-red-500/20" : ""}
                            />
                            {errors.farmerName && (
                                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                    {errors.farmerName.message}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Party: Company Name */}
                    {customerTypeValue === "Party" && (
                        <div>
                            <label htmlFor="companyName" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                Company / Firm Name <span className="text-red-500">*</span>
                            </label>
                            <Input
                                id="companyName"
                                type="text"
                                placeholder="e.g. Swara Agro Traders Pvt Ltd"
                                {...companyNameField}
                                onChange={handleFieldChange("companyName", companyNameField)}
                                className={errors.companyName ? "border-red-500 focus-visible:ring-red-500/20" : ""}
                            />
                            {errors.companyName && (
                                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                    {errors.companyName.message}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Party: Owner Name */}
                    {customerTypeValue === "Party" && (
                        <div>
                            <label htmlFor="ownerName" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                Owner / Contact Person <span className="text-red-500">*</span>
                            </label>
                            <Input
                                id="ownerName"
                                type="text"
                                placeholder="e.g. Suresh Mahadev Patil"
                                {...ownerNameField}
                                onChange={handleFieldChange("ownerName", ownerNameField)}
                                className={errors.ownerName ? "border-red-500 focus-visible:ring-red-500/20" : ""}
                            />
                            {errors.ownerName && (
                                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                    {errors.ownerName.message}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Section 2: Contact & Identification */}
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
                                onChange={(e) => {
                                    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
                                    handleFieldChange("contact", contactField)(e);
                                }}
                                className={`pl-9.5 ${errors.contact ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.contact && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.contact.message}
                            </p>
                        )}
                    </div>

                    {/* GSTIN Number (Party Only) */}
                    {customerTypeValue === "Party" && (
                        <div className="sm:col-span-2">
                            <label htmlFor="gstin" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                GSTIN Number <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                                <HiOutlineCreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                <Input
                                    id="gstin"
                                    type="text"
                                    maxLength={15}
                                    placeholder="e.g. 27ABCDE1234F1Z5"
                                    {...gstinField}
                                    onChange={(e) => {
                                        e.target.value = e.target.value.toUpperCase();
                                        handleFieldChange("gstin", gstinField)(e);
                                    }}
                                    className={`pl-9.5 uppercase ${errors.gstin ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                                />
                            </div>
                            {errors.gstin && (
                                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                    {errors.gstin.message}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Section 3: Wages & Financials */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border/50 pb-2.5">
                    <HiOutlineCurrencyRupee className="w-4 h-4 text-primary" />
                    <span>Opening Dues & Balances</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Opening Receivable */}
                    <div>
                        <label htmlFor="receivableAmount" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Opening Receivable (₹) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                                ₹
                            </span>
                            <Input
                                id="receivableAmount"
                                type="text"
                                min="0"
                                placeholder="0.00"
                                {...receivableAmountField}
                                onChange={handleFieldChange("receivableAmount", receivableAmountField)}
                                className={`pl-7 ${errors.receivableAmount ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.receivableAmount && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.receivableAmount.message}
                            </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Outstanding amount customer owes to you (Asset balance).
                        </p>
                    </div>

                    {/* Opening Payable */}
                    <div>
                        <label htmlFor="payableAmount" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                            Opening Payable (₹) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                                ₹
                            </span>
                            <Input
                                id="payableAmount"
                                type="text"
                                min="0"
                                placeholder="0.00"
                                {...payableAmountField}
                                onChange={handleFieldChange("payableAmount", payableAmountField)}
                                className={`pl-7 ${errors.payableAmount ? "border-red-500 focus-visible:ring-red-500/20" : ""}`}
                            />
                        </div>
                        {errors.payableAmount && (
                            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                {errors.payableAmount.message}
                            </p>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Credit balance you owe to customer (Liability balance).
                        </p>
                    </div>
                </div>
            </div>

            {/* Section 4: Address Information */}
            <div className="bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                        <HiOutlineMapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>Address Details</span>
                    </div>
                </div>

                <div>
                    <label htmlFor="address" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                        Billing / Residential Address <span className="text-red-500">*</span>
                    </label>
                    <textarea
                        id="address"
                        rows={3}
                        placeholder="Enter full village, taluka, street, district, or commercial premise address (3-150 characters)"
                        {...addressField}
                        onChange={handleFieldChange("address", addressField)}
                        className={`w-full rounded-md border bg-transparent p-3 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring resize-none dark:bg-input/30 ${errors.address ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-input"
                            }`}
                    />
                    {errors.address && (
                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                            {errors.address.message}
                        </p>
                    )}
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
                            <span>{isEditMode ? "Update Customer" : "Save Customer"}</span>
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
};

// =========================================================================
// MAIN PAGE COMPONENT: CUSTOMER WITH 3 TABS & ROUTES
// =========================================================================
export const Customer = ({ defaultType, defaultTab }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { customers, editingCustomer, setEditingCustomer } = useCustomer();

    const currentPath = location.pathname;

    // Determine active tab based on route
    const activeRouteTab = useMemo(() => {
        if (currentPath.includes("/customers/parties")) return "parties";
        if (currentPath.includes("/customers/add-customer")) return "add-customer";
        if (currentPath.includes("/customers/farmers")) return "farmers";
        if (defaultType === "Party") return "parties";
        if (defaultTab === "form") return "add-customer";
        return "farmers";
    }, [currentPath, defaultType, defaultTab]);

    const isEditMode = Boolean(editingCustomer && (editingCustomer._id || editingCustomer.id));

    // When edit customer triggered from grid
    const handleEditFromGrid = useCallback(
        (customer) => {
            setEditingCustomer(customer);
            navigate("/customers/add-customer");
        },
        [setEditingCustomer, navigate]
    );

    // When Add New clicked
    const handleAddNew = useCallback(
        (type = "Farmer") => {
            setEditingCustomer(null);
            navigate("/customers/add-customer");
        },
        [setEditingCustomer, navigate]
    );

    // When form completes or cancelled
    const handleFormBack = useCallback(
        (savedType) => {
            setEditingCustomer(null);
            if (savedType === "Party") {
                navigate("/customers/parties");
            } else {
                navigate("/customers/farmers");
            }
        },
        [setEditingCustomer, navigate]
    );

    const farmersCount = useMemo(() => customers.filter((c) => c.customerType === "Farmer").length, [customers]);
    const partiesCount = useMemo(() => customers.filter((c) => c.customerType === "Party").length, [customers]);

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
                            <span>
                                {activeRouteTab === "farmers"
                                    ? "Farmers Directory"
                                    : activeRouteTab === "parties"
                                        ? "Parties Directory"
                                        : isEditMode
                                            ? "Edit Customer"
                                            : "Add Customer"}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                {customers.length} Accounts
                            </span>
                        </h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Manage agricultural farmer accounts, commercial B2B party clients, and financial opening balances.
                        </p>
                    </div>
                </div>

                {/* 3 Segmented Navigation Tabs */}
                <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border/60 self-start sm:self-auto">
                    {/* Tab 1: Farmers */}
                    <button
                        type="button"
                        onClick={() => {
                            if (isEditMode) setEditingCustomer(null);
                            navigate("/customers/farmers");
                        }}
                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeRouteTab === "farmers"
                            ? "bg-background text-foreground shadow-xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineUser className="w-4 h-4 text-emerald-500" />
                        <span>Farmers ({farmersCount})</span>
                    </button>

                    {/* Tab 2: Parties */}
                    <button
                        type="button"
                        onClick={() => {
                            if (isEditMode) setEditingCustomer(null);
                            navigate("/customers/parties");
                        }}
                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeRouteTab === "parties"
                            ? "bg-background text-foreground shadow-xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineBuildingOffice2 className="w-4 h-4 text-blue-500" />
                        <span>Parties ({partiesCount})</span>
                    </button>

                    {/* Tab 3: Add / Edit Customer */}
                    <button
                        type="button"
                        onClick={() => {
                            navigate("/customers/add-customer");
                        }}
                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeRouteTab === "add-customer"
                            ? "bg-background text-foreground shadow-xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        {isEditMode ? (
                            <>
                                <HiOutlinePencilSquare className="w-4 h-4 text-amber-500" />
                                <span>Edit Customer</span>
                                <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                            </>
                        ) : (
                            <>
                                <HiOutlinePlus className="w-4 h-4 text-primary" />
                                <span>Add Customer</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Central KPI Cards */}
            <CustomerKpiCards customers={customers} />

            {/* Content Routed Views */}
            {activeRouteTab === "farmers" && (
                <CustomerList
                    customerTypeFilter="Farmer"
                    onAddNew={handleAddNew}
                    onEditCustomer={handleEditFromGrid}
                />
            )}

            {activeRouteTab === "parties" && (
                <CustomerList
                    customerTypeFilter="Party"
                    onAddNew={handleAddNew}
                    onEditCustomer={handleEditFromGrid}
                />
            )}

            {activeRouteTab === "add-customer" && (
                <AddCustomerForm
                    key={editingCustomer?._id || editingCustomer?.id || "create"}
                    initialCustomerType="Farmer"
                    onCancel={() => handleFormBack(editingCustomer?.customerType || "Farmer")}
                    onSuccess={handleFormBack}
                />
            )}
        </div>
    );
};

export default Customer;
