import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
    HiOutlineUser,
    HiOutlinePhone,
    HiOutlineEnvelope,
    HiOutlineCreditCard,
    HiOutlineArrowLeft,
    HiOutlineCheck,
    HiOutlineArrowPath,
    HiOutlineUsers,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineExclamationTriangle,
    HiOutlineBuildingOffice2,
    HiOutlineArrowDownCircle,
    HiOutlineArrowUpCircle,
    HiOutlineUserGroup,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { useCustomer } from "../customerContext";
import { exportToExcel } from "@/utils/excelExport";
import { formatDateToISO } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";
import { customerRegisterSchema } from "@/validations/customer.schema";
import { CUSTOMER_TYPE } from "@/validations/constants";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import { formatINR } from "@/utils/format";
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
    customerType: "Farmer",
    farmerName: "",
    companyName: "",
    ownerName: "",
    gstin: "",
    contact: "",
    email: "",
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
        <StatGrid columns={5}>
            <StatCard
                label="Active Customers"
                value={`${stats.active} / ${stats.total}`}
                caption={`${stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0}% active rate`}
                icon={HiOutlineUsers}
                tone="brand"
            />
            <StatCard
                label="Farmers"
                value={stats.farmersCount}
                caption={`${stats.activeFarmers} active producers`}
                icon={HiOutlineUser}
                tone="info"
            />
            <StatCard
                label="Parties (B2B)"
                value={stats.partiesCount}
                caption={`${stats.activeParties} active clients`}
                icon={HiOutlineBuildingOffice2}
                tone="purple"
            />
            <StatCard
                label="Receivable"
                value={formatINR(stats.totalReceivable)}
                caption="Dues to collect"
                icon={HiOutlineArrowDownCircle}
                tone="warning"
                highlight
            />
            <StatCard
                label="Payable"
                value={formatINR(stats.totalPayable)}
                caption="Dues to pay out"
                icon={HiOutlineArrowUpCircle}
                tone="danger"
                highlight
            />
        </StatGrid>
    );
};

// =========================================================================
// TAB: CUSTOMER TABLE (FARMERS / PARTIES DETAILS)
// =========================================================================
const CustomerList = ({ customerTypeFilter, onEditCustomer }) => {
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
    const gridRef = useRef(null);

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
                toast.error(title || "Something went wrong", { description: message });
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
            toast.error(title || "Something went wrong", { description: message });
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
            toast.success("Customer deleted", {
                description: `${name} has been removed.`,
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
        // Exactly what the table shows: farmer/party tab + search, column filters and sort
        const visibleRows = gridRef.current?.getVisibleRows?.() ?? rowData;
        if (!visibleRows || visibleRows.length === 0) {
            toast.error("No data available to export");
            return;
        }

        setIsExporting(true);
        try {
            const isFarmer = customerTypeFilter === "Farmer";
            const exportColumns = [
                { header: "#", key: "index", type: "index", formatter: (_, __, i) => i + 1 },
                { header: "Customer ID", key: "customerCode" },
                ...(isFarmer
                    ? [{ header: "Farmer Name", key: "farmerName" }]
                    : [
                        { header: "Company Name", key: "companyName" },
                        { header: "Owner / Contact Person", key: "ownerName" },
                        { header: "GSTIN", key: "gstin" },
                    ]),
                { header: "Contact Number", key: "contact" },
                { header: "Email", key: "email" },
                { header: "Address", key: "address", width: 36 },
                {
                    header: "Receivable (₹)",
                    key: "receivableAmount",
                    type: "currency",
                    total: true,
                    formatter: (val) => Number(val || 0),
                    tone: (val) => (Number(val) > 0 ? "warning" : undefined),
                },
                {
                    header: "Payable (₹)",
                    key: "payableAmount",
                    type: "currency",
                    total: true,
                    formatter: (val) => Number(val || 0),
                    tone: (val) => (Number(val) > 0 ? "danger" : undefined),
                },
                {
                    header: "Status",
                    key: "isActive",
                    formatter: (val) => (val !== false ? "Active" : "Inactive"),
                    tone: (v) => (v === "Active" ? "success" : "neutral"),
                },
                { header: "Joined On", key: "createdAt", type: "date" },
            ];

            const listName = customerTypeFilter === "Party" ? "Parties" : customerTypeFilter === "Farmer" ? "Farmers" : "Customers";
            await exportToExcel({
                data: visibleRows,
                columns: exportColumns,
                fileName: `${listName}_Directory_${formatDateToISO(new Date())}`,
                sheetName: listName,
                title: `${listName} Directory`,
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

            // Customer ID (e.g. SECUS001)
            {
                headerName: "Customer ID",
                field: "customerCode",
                width: 120,
                minWidth: 105,
                pinned: "left",
                cellClass: "font-mono text-xs font-semibold text-primary",
                valueFormatter: (params) => params.value || "—",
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
                ref={gridRef}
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
                email: editingCustomer.email || "",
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
                email: values.email?.trim().toLowerCase() || "",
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
                toast.success("Customer updated", {
                    description: `${payload.farmerName || payload.companyName} details have been updated.`,
                });
                setEditingCustomer(null);
            } else {
                await addCustomer(payload);
                toast.success("Customer created", {
                    description: `${payload.farmerName || payload.companyName} has been added to the system.`,
                });
            }
            onSuccess(payload.customerType);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Something went wrong", { description: message });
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
                email: editingCustomer.email || "",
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
    const emailField = register("email");
    const addressField = register("address");
    const receivableAmountField = register("receivableAmount", { valueAsNumber: true });
    const payableAmountField = register("payableAmount", { valueAsNumber: true });

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pb-8" noValidate>
            <FormHeader
                title={
                    isEditMode
                        ? `Edit Profile: ${editingCustomer?.farmerName || editingCustomer?.companyName || "Customer"}`
                        : `New ${customerTypeValue || "Customer"} Registration`
                }
                description={
                    isEditMode
                        ? "Modify customer credentials, billing address, and financial opening balances."
                        : "Enter complete profile information to onboard and activate customer account."
                }
                actions={
                    <Button type="button" variant="outline" size="sm" onClick={onCancel} className="cursor-pointer">
                        <HiOutlineArrowLeft className="size-3.5" />
                        <span>Cancel & Back</span>
                    </Button>
                }
            />

            <FormSection title="Role & Customer Category">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Customer Type */}
                    <div>
                        <FormLabel required>
                            Customer Type
                        </FormLabel>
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
                                    <SelectTrigger className={errors.customerType ? "border-destructive" : ""}>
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
                            <FieldError>
                                {errors.customerType.message}
                            </FieldError>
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
                            <FormLabel htmlFor="farmerName" required>
                                Farmer Full Name
                            </FormLabel>
                            <Input
                                id="farmerName"
                                type="text"
                                placeholder="e.g. Ramesh Shankar Patil"
                                {...farmerNameField}
                                onChange={handleFieldChange("farmerName", farmerNameField)}
                                className={errors.farmerName ? "border-destructive focus-visible:ring-destructive/20" : ""}
                            />
                            {errors.farmerName && (
                                <FieldError>
                                    {errors.farmerName.message}
                                </FieldError>
                            )}
                        </div>
                    )}

                    {/* Party: Company Name */}
                    {customerTypeValue === "Party" && (
                        <div>
                            <FormLabel htmlFor="companyName" required>
                                Company / Firm Name
                            </FormLabel>
                            <Input
                                id="companyName"
                                type="text"
                                placeholder="e.g. Shree Agro Traders Pvt Ltd"
                                {...companyNameField}
                                onChange={handleFieldChange("companyName", companyNameField)}
                                className={errors.companyName ? "border-destructive focus-visible:ring-destructive/20" : ""}
                            />
                            {errors.companyName && (
                                <FieldError>
                                    {errors.companyName.message}
                                </FieldError>
                            )}
                        </div>
                    )}

                    {/* Party: Owner Name */}
                    {customerTypeValue === "Party" && (
                        <div>
                            <FormLabel htmlFor="ownerName" required>
                                Owner / Contact Person
                            </FormLabel>
                            <Input
                                id="ownerName"
                                type="text"
                                placeholder="e.g. Suresh Mahadev Patil"
                                {...ownerNameField}
                                onChange={handleFieldChange("ownerName", ownerNameField)}
                                className={errors.ownerName ? "border-destructive focus-visible:ring-destructive/20" : ""}
                            />
                            {errors.ownerName && (
                                <FieldError>
                                    {errors.ownerName.message}
                                </FieldError>
                            )}
                        </div>
                    )}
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
                                onChange={(e) => {
                                    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
                                    handleFieldChange("contact", contactField)(e);
                                }}
                                className={`pl-9.5 ${errors.contact ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.contact && (
                            <FieldError>
                                {errors.contact.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Email (optional): bills are emailed here */}
                    <div>
                        <FormLabel htmlFor="email">Email</FormLabel>
                        <div className="relative">
                            <HiOutlineEnvelope className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="email"
                                type="email"
                                autoComplete="off"
                                placeholder="Optional, for bill emails"
                                {...emailField}
                                onChange={handleFieldChange("email", emailField)}
                                className={`pl-9.5 ${errors.email ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.email && <FieldError>{errors.email.message}</FieldError>}
                    </div>

                    {/* GSTIN Number (Party Only) */}
                    {customerTypeValue === "Party" && (
                        <div className="sm:col-span-2">
                            <FormLabel htmlFor="gstin" required>
                                GSTIN Number
                            </FormLabel>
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
                                    className={`pl-9.5 uppercase ${errors.gstin ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                                />
                            </div>
                            {errors.gstin && (
                                <FieldError>
                                    {errors.gstin.message}
                                </FieldError>
                            )}
                        </div>
                    )}
                </div>
            </FormSection>

            <FormSection title="Opening Dues & Balances">

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Opening Receivable */}
                    <div>
                        <FormLabel htmlFor="receivableAmount" required>
                            Opening Receivable (₹)
                        </FormLabel>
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
                                className={`pl-7 ${errors.receivableAmount ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.receivableAmount && (
                            <FieldError>
                                {errors.receivableAmount.message}
                            </FieldError>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Outstanding amount customer owes to you (Asset balance).
                        </p>
                    </div>

                    {/* Opening Payable */}
                    <div>
                        <FormLabel htmlFor="payableAmount" required>
                            Opening Payable (₹)
                        </FormLabel>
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
                                className={`pl-7 ${errors.payableAmount ? "border-destructive focus-visible:ring-destructive/20" : ""}`}
                            />
                        </div>
                        {errors.payableAmount && (
                            <FieldError>
                                {errors.payableAmount.message}
                            </FieldError>
                        )}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Credit balance you owe to customer (Liability balance).
                        </p>
                    </div>
                </div>
            </FormSection>

            <FormSection title="Address Details">
                <div>
                    <FormLabel htmlFor="address" required>
                        Billing / Residential Address
                    </FormLabel>
                    <Textarea
                        id="address"
                        rows={3}
                        placeholder="Enter full village, taluka, street, district, or commercial premise address (3-150 characters)"
                        {...addressField}
                        onChange={handleFieldChange("address", addressField)}
                        aria-invalid={Boolean(errors.address)}
                    />
                    {errors.address && (
                        <FieldError>
                            {errors.address.message}
                        </FieldError>
                    )}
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
                            <span>{isEditMode ? "Update Customer" : "Save Customer"}</span>
                        </>
                    )}
                </Button>
            </FormActions>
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
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title={
                    activeRouteTab === "farmers"
                        ? "Farmers Directory"
                        : activeRouteTab === "parties"
                            ? "Parties Directory"
                            : isEditMode
                                ? "Edit Customer"
                                : "Add Customer"
                }
                badge={`${customers.length} Accounts`}
                description="Manage agricultural farmer accounts, commercial B2B party clients, and financial opening balances."
                tabs={
                    <PageTabs
                        value={activeRouteTab}
                        onChange={(tab) => {
                            if (tab !== "add-customer" && isEditMode) setEditingCustomer(null);
                            navigate(`/customers/${tab}`);
                        }}
                        items={[
                            { value: "farmers", label: "Farmers", count: farmersCount },
                            { value: "parties", label: "Parties", count: partiesCount },
                            isEditMode
                                ? { value: "add-customer", label: "Edit Customer", status: "Editing" }
                                : { value: "add-customer", label: "Add Customer" },
                        ]}
                    />
                }
            />

            {/* Central KPI Cards */}
            <CustomerKpiCards customers={customers} />

            {/* Content Routed Views */}
            {activeRouteTab === "farmers" && (
                <CustomerList
                    customerTypeFilter="Farmer"
                    onEditCustomer={handleEditFromGrid}
                />
            )}

            {activeRouteTab === "parties" && (
                <CustomerList
                    customerTypeFilter="Party"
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
