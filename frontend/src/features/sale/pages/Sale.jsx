import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useForm, Controller, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
    HiOutlineReceiptPercent,
    HiOutlinePlus,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineCheck,
    HiOutlineArrowLeft,
    HiOutlineCurrencyRupee,
    HiOutlineMapPin,
    HiOutlinePhone,
    HiOutlineEye,
    HiOutlineInformationCircle,
    HiOutlineCheckCircle,
    HiOutlineClock,
    HiOutlineExclamationTriangle,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import FilterBar, { FilterSelect } from "@/components/page/FilterBar";
import { PAYMENT_STATUS_OPTIONS, optionLabel } from "@/config/filters";
import { useSale } from "../saleContext";
import { useAuth } from "@/features/auth/authContext";
import { customerService } from "@/features/customer/customer.service";
import { productService } from "@/features/production/product.service";
import { productionService } from "@/features/production/production.service";
import { exportToExcel, describeDateRange } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { formatDateToISO } from "@/utils/dateUtils";
import { sellSchema } from "@/validations/sell.schema";
import { PAYMENT_MODES } from "@/validations/constants";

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
import { SearchableSelect } from "@/components/ui/searchable-select";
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
import { Dialog, DialogContent } from "@/components/ui/dialog";
import SaleInvoice from "./SaleInvoice";

const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000; // 48 Hours

const DEFAULT_LINE_ITEM = {
    productId: "",
    unit: "QTY",
    quantity: 1,
    weight: 0,
    rate: 0,
};

// =========================================================================
// KPI SUMMARY CARDS
// =========================================================================
const SaleKpiCards = ({ sells = [] }) => {
    const stats = useMemo(() => {
        const totalCount = sells.length;
        let totalRevenue = 0;
        let paidAmount = 0;
        let unpaidAmount = 0;
        let paidCount = 0;
        let unpaidCount = 0;

        for (const s of sells) {
            const amt = Number(s.totalAmount) || 0;
            totalRevenue += amt;
            if (s.isPaid) {
                paidAmount += amt;
                paidCount += 1;
            } else {
                unpaidAmount += amt;
                unpaidCount += 1;
            }
        }

        return {
            totalCount,
            totalRevenue,
            paidAmount,
            paidCount,
            unpaidAmount,
            unpaidCount,
        };
    }, [sells]);

    return (
        <StatGrid>
            <StatCard
                label="Total Invoices"
                value={stats.totalCount}
                caption="Across selected range"
                icon={HiOutlineReceiptPercent}
                tone="brand"
            />
            <StatCard
                label="Total Sales"
                value={formatINR(stats.totalRevenue)}
                caption="Gross billed volume"
                icon={HiOutlineCurrencyRupee}
                tone="purple"
            />
            <StatCard
                label="Settled & Paid"
                value={formatINR(stats.paidAmount)}
                caption={`${stats.paidCount} paid invoices`}
                icon={HiOutlineCheckCircle}
                tone="success"
                highlight
            />
            <StatCard
                label="Pending / Credit"
                value={formatINR(stats.unpaidAmount)}
                caption={`${stats.unpaidCount} credit invoices`}
                icon={HiOutlineClock}
                tone="danger"
                highlight
            />
        </StatGrid>
    );
};

// =========================================================================
// TAB 1: INVOICES LIST (AG GRID TABLE - STYLED SAME AS EMPLOYEE TABLE)
// Order: Checkbox, # (Sr.), Actions, Bill ID, Date, Customer, Products, Discount, Total, Payment Status
// =========================================================================
const InvoicesList = ({ onEditInvoice, onViewInvoice }) => {
    const { sells, isLoading, getSells, deleteSell, dateRange, setDateRange } = useSale();
    const { user } = useAuth();

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [statusFilter, setStatusFilter] = useState("ALL"); // ALL | PAID | UNPAID
    const gridRef = useRef(null);

    // Filtered sells based on status
    const filteredSells = useMemo(() => {
        if (statusFilter === "PAID") return sells.filter((s) => s.isPaid);
        if (statusFilter === "UNPAID") return sells.filter((s) => !s.isPaid);
        return sells;
    }, [sells, statusFilter]);

    // Handle delete confirmation
    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setIsDeleting(true);
        try {
            await deleteSell(deleteTarget._id || deleteTarget.id);
            toast.success("Sale bill deleted successfully", {
                description: `Invoice #${String(deleteTarget._id).slice(-8).toUpperCase()} has been deleted and inventory restored.`,
            });
            setDeleteTarget(null);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        } finally {
            setIsDeleting(false);
        }
    };

    // Export to Excel
    const handleExport = async () => {
        // Exactly what the table shows: status filter + table search, column filters and sort
        const visibleSells = gridRef.current?.getVisibleRows?.() ?? filteredSells;
        if (!visibleSells.length) {
            toast.info("No invoice records to export.");
            return;
        }
        setIsExporting(true);
        try {
            const exportData = visibleSells.map((s, idx) => {
                const customer = s.custId || {};
                const custName =
                    customer.customerType === "Party"
                        ? customer.companyName || customer.ownerName || "Party Client"
                        : customer.farmerName || "Farmer Client";

                const itemsSummary = (s.products || [])
                    .map((p) => {
                        const name = p.productId?.name || p.productName || "Product";
                        const amount = p.unit === "QTY" ? `${p.quantity} QTY` : `${p.weight} KG`;
                        return `${name} (${amount})`;
                    })
                    .join(", ");

                return {
                    sr: idx + 1,
                    billId: String(s._id || "").slice(-8).toUpperCase(),
                    date: s.date,
                    customer: custName,
                    customerType: customer.customerType || "",
                    contact: customer.contact || "",
                    items: itemsSummary,
                    discount: Number(s.discount || 0),
                    totalAmount: Number(s.totalAmount || 0),
                    status: s.isPaid ? `Paid (${s.transactionMode || "Cash"})` : "Unpaid / Credit",
                    createdBy: s.createdBy?.name || "",
                };
            });

            await exportToExcel({
                data: exportData,
                columns: [
                    { header: "#", key: "sr", type: "index" },
                    { header: "Bill ID", key: "billId" },
                    { header: "Date", key: "date", type: "date" },
                    { header: "Customer", key: "customer" },
                    { header: "Customer Type", key: "customerType" },
                    { header: "Contact", key: "contact" },
                    { header: "Line Items", key: "items", width: 40 },
                    { header: "Discount (₹)", key: "discount", type: "currency", total: true },
                    { header: "Grand Total (₹)", key: "totalAmount", type: "currency", total: true },
                    {
                        header: "Payment Status",
                        key: "status",
                        tone: (value) => (String(value).startsWith("Paid") ? "success" : "danger"),
                    },
                    { header: "Billed By", key: "createdBy" },
                ],
                fileName: `Sales_Invoices_${dateRange.startDate}_to_${dateRange.endDate}`,
                sheetName: "Sales Invoices",
                title: "Sales Invoices",
                filters: [
                    { label: "Period", value: describeDateRange(dateRange.startDate, dateRange.endDate) },
                    { label: "Status", value: optionLabel(PAYMENT_STATUS_OPTIONS, statusFilter) },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });
            toast.success("Excel sheet generated successfully!");
        } catch (err) {
            toast.error("Export failed", { description: err.message });
        } finally {
            setIsExporting(false);
        }
    };

    // AG Grid Column Definitions - Exact matching Employee Table schema
    const columnDefs = useMemo(
        () => [
            // 1. Serial Number (#)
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

            // 2. Actions (Same icon and hover styling as Employee table)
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
                    const sell = params.data;
                    if (!sell) return null;

                    const billTime = new Date(sell.createdAt || sell.date).getTime();
                    const isWithin48h = Date.now() - billTime <= MAX_EDIT_WINDOW_MS;
                    const creatorId = sell.createdBy?._id || sell.createdBy;
                    const isCreator = String(creatorId) === String(user?._id || user?.id) || user?.role === "Admin";
                    const canEdit = isWithin48h && isCreator;

                    return (
                        <div className="flex items-center justify-center gap-1 h-full">
                            {/* View / Print */}
                            <button
                                type="button"
                                onClick={() => onViewInvoice(sell)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary hover:text-primary/80 transition-colors cursor-pointer"
                                title="View / Print Invoice"
                                aria-label="View / Print Invoice"
                            >
                                <HiOutlineEye className="w-4 h-4" />
                            </button>

                            {/* Edit */}
                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => onEditInvoice(sell)}
                                className={`p-1.5 rounded-md transition-colors ${canEdit
                                    ? "hover:bg-primary/10 text-primary hover:text-primary/80 cursor-pointer"
                                    : "text-muted-foreground/30 cursor-not-allowed"
                                    }`}
                                title={
                                    !isWithin48h
                                        ? "Bill is locked (exceeded 48h limit)"
                                        : !isCreator
                                            ? "Only creator can edit bill"
                                            : "Edit Sale Bill"
                                }
                                aria-label="Edit Sale Bill"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>

                            {/* Delete */}
                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => setDeleteTarget(sell)}
                                className={`p-1.5 rounded-md transition-colors ${canEdit
                                    ? "hover:bg-red-500/10 text-red-600 dark:text-red-400 hover:text-red-700 cursor-pointer"
                                    : "text-muted-foreground/30 cursor-not-allowed"
                                    }`}
                                title={
                                    !isWithin48h
                                        ? "Bill is locked (exceeded 48h limit)"
                                        : !isCreator
                                            ? "Only creator can delete bill"
                                            : "Delete Sale Bill"
                                }
                                aria-label="Delete Sale Bill"
                            >
                                <HiOutlineTrash className="w-4 h-4" />
                            </button>
                        </div>
                    );
                },
            },

            // 3. Bill ID
            {
                headerName: "Bill ID",
                field: "_id",
                width: 120,
                minWidth: 105,
                maxWidth: 135,
                headerClass: "ag-header-center",
                cellClass: "text-center justify-center font-mono font-bold text-primary",
                cellRenderer: (params) => {
                    const id = params.value || "";
                    const short = id.slice(-8).toUpperCase();
                    return (
                        <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                            #{short}
                        </span>
                    );
                },
            },

            // 4. Date
            {
                headerName: "Date",
                field: "date",
                width: 125,
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs font-semibold text-foreground",
                valueFormatter: (params) => {
                    if (!params.value) return "-";
                    return new Date(params.value).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    });
                },
            },

            // 5. Customer
            {
                headerName: "Customer",
                field: "custId",
                minWidth: 180,
                flex: 1,
                cellClass: "font-semibold text-foreground",
                cellRenderer: (params) => {
                    const cust = params.value || {};
                    const name =
                        cust.customerType === "Party"
                            ? cust.companyName || cust.ownerName || "Party Client"
                            : cust.farmerName || "Farmer Client";

                    return (
                        <div className="flex flex-col justify-center leading-tight py-1">
                            <div className="flex items-center gap-1.5 font-bold text-foreground text-xs truncate">
                                <span>{name}</span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-semibold bg-muted text-muted-foreground">
                                    {cust.customerType || "Customer"}
                                </span>
                            </div>
                            <span className="text-[11px] text-muted-foreground truncate">
                                {cust.contact || "No contact"}
                            </span>
                        </div>
                    );
                },
            },

            // 6. Product (Line Items)
            {
                headerName: "Product",
                field: "products",
                minWidth: 210,
                flex: 1.2,
                cellRenderer: (params) => {
                    const prods = params.value || [];
                    if (!prods.length) return "-";
                    return (
                        <div className="flex items-center gap-1.5 truncate text-xs text-foreground/90 font-medium">
                            <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-bold">
                                {prods.length} {prods.length === 1 ? "Item" : "Items"}
                            </span>
                            <span className="truncate">
                                {prods
                                    .map((p) => {
                                        const name = p.productId?.name || p.productName || "Product";
                                        const amt = p.unit === "QTY" ? `${p.quantity} QTY` : `${p.weight} KG`;
                                        return `${name} (${amt})`;
                                    })
                                    .join(", ")}
                            </span>
                        </div>
                    );
                },
            },

            // 7. Discount
            {
                headerName: "Discount (₹)",
                field: "discount",
                width: 125,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 tracking-wider",
                cellRenderer: (params) => {
                    const val = Number(params.value || 0);
                    return val > 0 ? `-₹${val.toFixed(2)}` : "₹0.00";
                },
            },

            // 8. Total
            {
                headerName: "Total (₹)",
                field: "totalAmount",
                width: 135,
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs font-black text-foreground tracking-wider",
                valueFormatter: (params) => {
                    const val = Number(params.value || 0);
                    return `₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                },
            },

            // 9. Payment Status (Styled same as Employee Status Badge)
            {
                headerName: "Payment Status",
                field: "isPaid",
                width: 150,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isPaid = params.value;
                    const mode = params.data?.transactionMode || "Cash";
                    return (
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all select-none ${isPaid
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                                : "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25"
                                }`}
                        >
                            <span>{isPaid ? `Paid (${mode})` : "Unpaid / Credit"}</span>
                        </span>
                    );
                },
            },
        ],
        [user, onEditInvoice, onViewInvoice]
    );

    return (
        <div className="w-full space-y-3">
            {/* KPI Cards */}
            <SaleKpiCards sells={sells} />

            <FilterBar>
                <DateFilter
                    className="contents"
                    value={dateRange}
                    onChange={(newRange) => {
                        setDateRange(newRange);
                        getSells(newRange);
                    }}
                />
                <FilterSelect label="Payment status" value={statusFilter} onChange={setStatusFilter} options={PAYMENT_STATUS_OPTIONS} />
            </FilterBar>

            {/* Invoices Table with integrated Toolbar - EXACT SAME AS EMPLOYEE TABLE */}
            <AgGridTable
                ref={gridRef}
                rowData={filteredSells}
                columnDefs={columnDefs}
                isLoading={isLoading}
                searchPlaceholder="Search invoices by customer, ID, or product..."
                enableSearch={true}
                enableExport={false}
                pagination={true}
                pageSize={15}
                pageSizeOptions={[10, 15, 25, 50, 100]}
                height="calc(100vh - 280px)"
                noRowsMessage="No sales invoices found for this date range."
                toolbarActions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => getSells(dateRange)}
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
                                onClick={handleExport}
                                disabled={isExporting || filteredSells.length === 0}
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
                <AlertDialogContent className="max-w-md rounded-2xl border-border/80">
                    <AlertDialogHeader>
                        <div className="size-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center mb-2">
                            <HiOutlineExclamationTriangle className="size-6" />
                        </div>
                        <AlertDialogTitle className="text-base font-bold text-foreground">
                            Delete Sale Invoice #{String(deleteTarget?._id || "").slice(-8).toUpperCase()}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
                            This will reverse the financial ledger entries, refund deducted product quantities/weights
                            back to the Store inventory, and delete any associated payment transaction.
                            <br />
                            <strong className="text-rose-600 dark:text-rose-400 mt-1 block">
                                This action cannot be undone.
                            </strong>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel disabled={isDeleting} className="text-xs h-8 cursor-pointer">
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isDeleting}
                            onClick={handleConfirmDelete}
                            className="text-xs h-8 bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer gap-1.5"
                        >
                            {isDeleting ? <CgSpinner className="size-3.5 animate-spin" /> : <HiOutlineTrash className="size-3.5" />}
                            <span>Delete Bill</span>
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

// =========================================================================
// TAB 2: ADD / EDIT INVOICE FORM (Designed matching AddEmployeeForm in Employee.jsx)
// Features: Real-time auto-calculation of line total, subtotal, and grand total on every keystroke,
// Add Product button positioned directly below product line items,
// and real-time ledger settlement simulation.
// =========================================================================
const AddInvoiceForm = ({ onCancel, onSuccess }) => {
    const { editingSell, setEditingSell, addSell, updateSell } = useSale();
    const isEditMode = Boolean(editingSell && (editingSell._id || editingSell.id));

    // Customers & Products async states
    const [customers, setCustomers] = useState([]);
    const [productsList, setProductsList] = useState([]);
    const [availableStocks, setAvailableStocks] = useState({}); // { [productId]: stockNumber }
    const [loadingData, setLoadingData] = useState(true);

    // Fetch customers, products, and available store stock
    useEffect(() => {
        let isMounted = true;
        const loadFormData = async () => {
            setLoadingData(true);
            try {
                const [custRes, prodRes, stockRes] = await Promise.all([
                    customerService.getCustomerList(),
                    productService.getAllProducts(),
                    productionService.getAvailableStock(),
                ]);

                if (!isMounted) return;

                const custList = custRes?.data?.data?.customers || custRes?.data?.data || [];
                const prodList = prodRes?.data?.data?.products || prodRes?.data?.data || [];
                const stockList = stockRes?.data?.data?.stocks || stockRes?.data?.data || [];

                setCustomers(Array.isArray(custList) ? custList.filter((c) => c.isActive !== false) : []);
                setProductsList(Array.isArray(prodList) ? prodList.filter((p) => p.isActive !== false) : []);

                // Map stock
                const stockMap = {};
                if (Array.isArray(stockList)) {
                    stockList.forEach((s) => {
                        const pid = s.productId?._id || s.productId;
                        if (pid) stockMap[String(pid)] = Number(s.availableStock) || 0;
                    });
                }
                setAvailableStocks(stockMap);
            } catch (err) {
                console.error("Failed to load invoice form dependencies:", err);
                toast.error("Could not load customers or products list");
            } finally {
                if (isMounted) setLoadingData(false);
            }
        };

        loadFormData();
        return () => {
            isMounted = false;
        };
    }, []);

    // Form setup with Zod
    const {
        control,
        register,
        handleSubmit,
        reset,
        setValue,
        clearErrors,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(sellSchema),
        defaultValues: {
            date: formatDateToISO(new Date()),
            custId: "",
            products: [{ ...DEFAULT_LINE_ITEM }],
            discount: 0,
            isPaid: false,
            transactionMode: undefined,
            remark: "",
        },
    });

    const { fields, append, remove } = useFieldArray({
        control,
        name: "products",
    });

    // Reactive subscription to inputs using useWatch for INSTANT real-time auto calculation
    const watchedProducts = useWatch({
        control,
        name: "products",
        defaultValue: [{ ...DEFAULT_LINE_ITEM }],
    });
    const watchedDiscount = useWatch({
        control,
        name: "discount",
        defaultValue: 0,
    });
    const watchedCustId = useWatch({
        control,
        name: "custId",
    });
    const watchedIsPaid = useWatch({
        control,
        name: "isPaid",
    });
    const watchedTransactionMode = useWatch({
        control,
        name: "transactionMode",
    });

    // Populate form if in edit mode
    useEffect(() => {
        if (isEditMode && editingSell) {
            const billDate = editingSell.date
                ? formatDateToISO(new Date(editingSell.date))
                : formatDateToISO(new Date());

            const formattedItems = (editingSell.products || []).map((item) => {
                const prodId = item.productId?._id || item.productId;
                return {
                    productId: String(prodId || ""),
                    unit: item.unit || "QTY",
                    quantity: item.unit === "QTY" ? Number(item.quantity || 1) : 0,
                    weight: item.unit === "WEIGHT" ? Number(item.weight || 0) : 0,
                    rate: Number(item.rate || 0),
                };
            });

            reset({
                date: billDate,
                custId: String(editingSell.custId?._id || editingSell.custId || ""),
                products: formattedItems.length > 0 ? formattedItems : [{ ...DEFAULT_LINE_ITEM }],
                discount: Number(editingSell.discount || 0),
                isPaid: Boolean(editingSell.isPaid),
                transactionMode: editingSell.isPaid ? editingSell.transactionMode : undefined,
                remark: editingSell.remark || "",
            });
        }
    }, [isEditMode, editingSell, reset]);

    // Selected customer details
    const selectedCustomer = useMemo(() => {
        return customers.find((c) => String(c._id || c.id) === String(watchedCustId)) || null;
    }, [customers, watchedCustId]);

    // Real-time calculation of line items subtotal and grand total on every single keystroke
    const { rawTotal, grandTotal } = useMemo(() => {
        let raw = 0;
        if (Array.isArray(watchedProducts)) {
            for (const item of watchedProducts) {
                const rate = Number(item?.rate) || 0;
                const amt = item?.unit === "QTY" ? Number(item?.quantity) || 0 : Number(item?.weight) || 0;
                raw += amt * rate;
            }
        }
        const gross = Number(raw.toFixed(2));
        const disc = Number((Number(watchedDiscount) || 0).toFixed(2));
        const net = Math.max(0, Number((gross - disc).toFixed(2)));
        return { rawTotal: gross, grandTotal: net };
    }, [watchedProducts, watchedDiscount]);

    // Real-time financial settlement simulation (Pure calculation matching backend)
    const settlementPreview = useMemo(() => {
        if (!selectedCustomer) return null;

        const initialRec = Number(selectedCustomer.receivableAmount || 0);
        const initialPay = Number(selectedCustomer.payableAmount || 0);
        const billTotal = grandTotal;

        let finalCustRec = initialRec;
        let finalCustPay = initialPay;
        let payableOffset = 0;
        let paidAmount = 0;
        let addedToRec = 0;

        if (initialPay > 0) {
            payableOffset = Math.min(initialPay, billTotal);
            finalCustPay = Number((initialPay - payableOffset).toFixed(2));
            const remainingBill = Number((billTotal - payableOffset).toFixed(2));

            if (remainingBill > 0) {
                if (watchedIsPaid) {
                    paidAmount = remainingBill;
                } else {
                    finalCustRec = Number((initialRec + remainingBill).toFixed(2));
                    addedToRec = remainingBill;
                }
            }
        } else {
            if (watchedIsPaid) {
                paidAmount = billTotal;
            } else {
                finalCustRec = Number((initialRec + billTotal).toFixed(2));
                addedToRec = billTotal;
            }
        }

        return {
            initialRec,
            initialPay,
            payableOffset,
            paidAmount,
            addedToRec,
            finalCustRec,
            finalCustPay,
        };
    }, [selectedCustomer, grandTotal, watchedIsPaid]);

    // When product selection changes in a line item
    const handleProductSelect = (index, productId) => {
        const prod = productsList.find((p) => String(p._id || p.id) === String(productId));
        if (!prod) return;

        const unit = prod.unit || "QTY";
        const baseRate = Number(prod.price || prod.baseRate || 0);

        setValue(`products.${index}.productId`, String(productId), { shouldValidate: true });
        setValue(`products.${index}.unit`, unit, { shouldValidate: true });
        setValue(`products.${index}.rate`, baseRate, { shouldValidate: true });

        if (unit === "QTY") {
            setValue(`products.${index}.quantity`, 1, { shouldValidate: true });
            setValue(`products.${index}.weight`, 0, { shouldValidate: true });
        } else {
            setValue(`products.${index}.quantity`, 0, { shouldValidate: true });
            setValue(`products.${index}.weight`, 1, { shouldValidate: true });
        }

        clearErrors(`products.${index}`);
    };

    // Form submission
    const onSubmit = async (values) => {
        try {
            // Clean products array matching backend validation discriminated union
            const cleanedProducts = values.products.map((item) => {
                const isQty = item.unit === "QTY";
                const baseItem = {
                    productId: item.productId,
                    unit: item.unit,
                    rate: Number(Number(item.rate).toFixed(2)),
                };

                if (isQty) {
                    return {
                        ...baseItem,
                        quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
                    };
                } else {
                    return {
                        ...baseItem,
                        weight: Number(Number(item.weight || 0).toFixed(2)),
                    };
                }
            });

            const payload = {
                date: values.date,
                custId: values.custId,
                products: cleanedProducts,
                discount: Number(Number(values.discount || 0).toFixed(2)),
                isPaid: Boolean(values.isPaid),
                transactionMode: values.isPaid ? values.transactionMode : undefined,
                remark: values.remark ? String(values.remark).trim() : undefined,
            };

            if (isEditMode) {
                const sellId = editingSell._id || editingSell.id;
                await updateSell(sellId, payload);
                toast.success("Sale bill updated successfully!", {
                    description: `Invoice #${String(sellId).slice(-8).toUpperCase()} has been modified.`,
                });
                setEditingSell(null);
            } else {
                await addSell(payload);
                toast.success("Sale bill created successfully!", {
                    description: `Invoice generated for ${selectedCustomer?.farmerName || selectedCustomer?.companyName || "customer"}.`,
                });
            }
            onSuccess();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        }
    };

    // Reset Form
    const handleReset = () => {
        if (isEditMode && editingSell) {
            reset();
        } else {
            reset({
                date: formatDateToISO(new Date()),
                custId: "",
                products: [{ ...DEFAULT_LINE_ITEM }],
                discount: 0,
                isPaid: false,
                transactionMode: undefined,
                remark: "",
            });
        }
        clearErrors();
        toast.info("Invoice form has been reset");
    };

    // Customer Select options
    const customerOptions = useMemo(() => {
        return customers.map((c) => {
            const name =
                c.customerType === "Party"
                    ? c.companyName || c.ownerName || "Party Client"
                    : c.farmerName || "Farmer Client";

            return {
                value: String(c._id || c.id),
                label: name,
                subLabel: c.contact ? `Contact: ${c.contact}` : "",
                badge: c.customerType || "Customer",
            };
        });
    }, [customers]);

    // Product Select options
    const productOptions = useMemo(() => {
        return productsList.map((p) => {
            const pid = String(p._id || p.id);
            const stock = availableStocks[pid] ?? 0;
            return {
                value: pid,
                label: p.name,
                subLabel: `Stock: ${stock} ${p.unit}`,
                badge: p.unit,
            };
        });
    }, [productsList, availableStocks]);

    if (loadingData) {
        return (
            <div className="flex flex-col items-center justify-center p-12 space-y-3 bg-card rounded-2xl border border-border/80">
                <CgSpinner className="size-8 animate-spin text-primary" />
                <p className="text-xs font-semibold text-muted-foreground">
                    Loading customers and inventory products...
                </p>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pb-8" noValidate>
            <FormHeader
                title={isEditMode ? "Edit Sale Invoice" : "Generate Sale Invoice"}
                badge={
                    isEditMode && (
                        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                            #{String(editingSell?._id || "").slice(-8).toUpperCase()}
                        </span>
                    )
                }
                description={
                    isEditMode
                        ? "Modify line items, quantities, and discount (allowed within 48h of bill generation)."
                        : "Add line items, deduct store inventory in real-time, and settle customer ledger balances."
                }
                actions={
                    <Button type="button" variant="outline" size="sm" onClick={onCancel} className="cursor-pointer">
                        <HiOutlineArrowLeft className="size-3.5" />
                        <span>Cancel & Back</span>
                    </Button>
                }
            />

            <FormSection title="Customer & Billing Information">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Invoice Date */}
                    <div>
                        <FormLabel required>
                            Invoice Date
                        </FormLabel>
                        <Input
                            type="date"
                            max={formatDateToISO(new Date())}
                            {...register("date")}
                            className={errors.date ? "border-destructive focus-visible:ring-destructive/20" : ""}
                        />
                        {errors.date && (
                            <FieldError>
                                {errors.date.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Customer Selection */}
                    <div className="sm:col-span-2">
                        <FormLabel required>
                            Customer / Client
                        </FormLabel>
                        <Controller
                            name="custId"
                            control={control}
                            render={({ field }) => (
                                <SearchableSelect
                                    options={customerOptions}
                                    value={field.value}
                                    onChange={(val) => {
                                        clearErrors("custId");
                                        field.onChange(val);
                                    }}
                                    placeholder="Search customer by name or contact..."
                                    searchPlaceholder="Type customer name..."
                                    emptyText="No customer matching search."
                                    className={errors.custId ? "border-destructive" : ""}
                                />
                            )}
                        />
                        {errors.custId && (
                            <FieldError>
                                {errors.custId.message}
                            </FieldError>
                        )}
                    </div>
                </div>

                {/* Selected Customer Snapshot Card */}
                {selectedCustomer && (
                    <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="font-bold text-foreground">
                                    {selectedCustomer.farmerName || selectedCustomer.companyName}
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.2 rounded-full bg-primary/10 text-primary">
                                    {selectedCustomer.customerType}
                                </span>
                                {selectedCustomer.contact && (
                                    <span className="text-muted-foreground flex items-center gap-1">
                                        <HiOutlinePhone className="size-3" />
                                        {selectedCustomer.contact}
                                    </span>
                                )}
                            </div>
                            {selectedCustomer.address && (
                                <p className="text-muted-foreground text-[11px] flex items-center gap-1">
                                    <HiOutlineMapPin className="size-3 shrink-0" />
                                    <span>{selectedCustomer.address}</span>
                                </p>
                            )}
                        </div>

                        <div className="flex items-center gap-4 bg-background/60 p-2 rounded-lg border border-border/60">
                            <div>
                                <span className="text-[10px] text-muted-foreground block">
                                    Outstanding Receivable
                                </span>
                                <span className="font-bold text-amber-600 dark:text-amber-400">
                                    ₹{Number(selectedCustomer.receivableAmount || 0).toFixed(2)}
                                </span>
                            </div>
                            <div className="w-px h-6 bg-border" />
                            <div>
                                <span className="text-[10px] text-muted-foreground block">
                                    Customer Advance (Payable)
                                </span>
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    ₹{Number(selectedCustomer.payableAmount || 0).toFixed(2)}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </FormSection>

            <FormSection
                title={`Product Line Items · ${fields.length} ${fields.length === 1 ? "Product" : "Products"}`}
                description="Line totals and subtotal calculate automatically as you type."
            >

                {errors.products?.root && (
                    <FieldError className="mt-0">
                        {errors.products.root.message}
                    </FieldError>
                )}

                {/* Line Items Cards / Rows */}
                <div className="space-y-3">
                    {fields.map((fieldItem, index) => {
                        const currentItem = watchedProducts?.[index] || {};
                        const currentProductId = currentItem.productId;
                        const currentUnit = currentItem.unit || "QTY";
                        const currentQty = Number(currentItem.quantity || 0);
                        const currentWeight = Number(currentItem.weight || 0);
                        const currentRate = Number(currentItem.rate || 0);
                        const currentAmount = currentUnit === "QTY" ? currentQty : currentWeight;
                        const rowTotal = Number((currentAmount * currentRate).toFixed(2));

                        const availableStock = availableStocks[String(currentProductId)] ?? 0;
                        const isInsufficientStock = currentProductId && currentAmount > availableStock;

                        return (
                            <div
                                key={fieldItem.id}
                                className={`p-4 rounded-xl border transition-all ${isInsufficientStock
                                    ? "border-rose-500/60 bg-rose-500/5"
                                    : "border-border/70 bg-muted/20"
                                    }`}
                            >
                                <div className="flex items-center justify-between mb-3">
                                    <div className="flex items-center gap-2">
                                        <span className="size-5 rounded-full bg-primary/10 text-primary font-bold text-[10px] flex items-center justify-center">
                                            {index + 1}
                                        </span>
                                        <span className="text-xs font-bold text-foreground">
                                            Product Line #{index + 1}
                                        </span>
                                        {currentProductId && (
                                            <span className="text-[10px] font-semibold px-2 py-0.2 rounded-md bg-muted text-muted-foreground">
                                                Unit: {currentUnit}
                                            </span>
                                        )}
                                    </div>

                                    {fields.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => remove(index)}
                                            className="text-xs font-semibold text-rose-500 hover:text-rose-600 p-1 rounded-md hover:bg-rose-500/10 cursor-pointer flex items-center gap-1"
                                        >
                                            <HiOutlineTrash className="size-3.5" />
                                            <span>Remove</span>
                                        </button>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-start">
                                    {/* Product Dropdown */}
                                    <div className="lg:col-span-2">
                                        <FormLabel required>
                                            Select Product
                                        </FormLabel>
                                        <Controller
                                            name={`products.${index}.productId`}
                                            control={control}
                                            render={({ field }) => (
                                                <SearchableSelect
                                                    options={productOptions}
                                                    value={field.value}
                                                    onChange={(val) => handleProductSelect(index, val)}
                                                    placeholder="Search product..."
                                                    searchPlaceholder="Product name..."
                                                    emptyText="No products found."
                                                    className={errors.products?.[index]?.productId ? "border-destructive" : ""}
                                                />
                                            )}
                                        />
                                        {errors.products?.[index]?.productId && (
                                            <FieldError>
                                                {errors.products[index].productId.message}
                                            </FieldError>
                                        )}
                                        {currentProductId && (
                                            <div className="flex items-center justify-between text-[11px] mt-1 text-muted-foreground">
                                                <span>Store Stock:</span>
                                                <span className={`font-bold ${isInsufficientStock ? "text-rose-600" : "text-emerald-600"}`}>
                                                    {availableStock} {currentUnit} available
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Quantity or Weight */}
                                    <div>
                                        <FormLabel required>
                                            {currentUnit === "QTY" ? "Quantity (Pieces)" : "Weight (KG)"}{" "}
                                        </FormLabel>
                                        <Input
                                            type="text"
                                            step={currentUnit === "QTY" ? "1" : "0.01"}
                                            min={currentUnit === "QTY" ? "1" : "0.01"}
                                            placeholder={currentUnit === "QTY" ? "e.g. 10" : "e.g. 25.50"}
                                            {...register(
                                                currentUnit === "QTY"
                                                    ? `products.${index}.quantity`
                                                    : `products.${index}.weight`,
                                                {
                                                    valueAsNumber: true,
                                                    onChange: (e) => {
                                                        const val = Number(e.target.value) || 0;
                                                        setValue(
                                                            currentUnit === "QTY"
                                                                ? `products.${index}.quantity`
                                                                : `products.${index}.weight`,
                                                            val,
                                                            { shouldValidate: true }
                                                        );
                                                    },
                                                }
                                            )}
                                            className={
                                                (currentUnit === "QTY"
                                                    ? errors.products?.[index]?.quantity
                                                    : errors.products?.[index]?.weight)
                                                    ? "border-destructive focus-visible:ring-destructive/20"
                                                    : ""
                                            }
                                        />
                                        {currentUnit === "QTY" && errors.products?.[index]?.quantity && (
                                            <FieldError>
                                                {errors.products[index].quantity.message}
                                            </FieldError>
                                        )}
                                        {currentUnit === "WEIGHT" && errors.products?.[index]?.weight && (
                                            <FieldError>
                                                {errors.products[index].weight.message}
                                            </FieldError>
                                        )}
                                        {isInsufficientStock && (
                                            <p className="mt-1 text-[10px] font-bold text-rose-600 flex items-center gap-1">
                                                <HiOutlineExclamationTriangle className="size-3" />
                                                Exceeds stock ({availableStock})
                                            </p>
                                        )}
                                    </div>

                                    {/* Rate */}
                                    <div>
                                        <FormLabel required>
                                            Rate per {currentUnit === "QTY" ? "Piece" : "KG"} (₹){" "}
                                        </FormLabel>
                                        <div className="relative">
                                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                                                ₹
                                            </span>
                                            <Input
                                                type="text"
                                                placeholder="0.00"
                                                {...register(`products.${index}.rate`, {
                                                    valueAsNumber: true,
                                                    onChange: (e) => {
                                                        const val = Number(e.target.value) || 0;
                                                        setValue(`products.${index}.rate`, val, { shouldValidate: true });
                                                    },
                                                })}
                                                className={`pl-6 ${errors.products?.[index]?.rate ? "border-destructive" : ""}`}
                                            />
                                        </div>
                                        {errors.products?.[index]?.rate && (
                                            <FieldError>
                                                {errors.products[index].rate.message}
                                            </FieldError>
                                        )}
                                    </div>

                                    {/* Row Item Total - Auto Calculated Instantly */}
                                    <div>
                                        <FormLabel className="text-muted-foreground">
                                            Line Total
                                        </FormLabel>
                                        <div className="h-9 px-3 rounded-md bg-muted/60 border border-border/60 flex items-center justify-between text-xs font-bold text-foreground">
                                            <span className="text-muted-foreground text-[11px]">Total:</span>
                                            <span className="text-primary font-black">₹{rowTotal.toFixed(2)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* ADD PRODUCT BUTTON BELOW ITEMS */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-border/50">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => append({ ...DEFAULT_LINE_ITEM })}
                        className="h-9 px-4 text-xs font-semibold gap-1.5 text-primary hover:bg-primary/10 border-dashed border-primary/50 hover:border-primary cursor-pointer w-full sm:w-auto"
                    >
                        <HiOutlinePlus className="size-4" />
                        <span>Add Product</span>
                    </Button>

                    {/* Auto-calculated Subtotal Display */}
                    <div className="bg-muted/40 px-4 py-2 rounded-lg border border-border/70 text-xs flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                        <span className="text-muted-foreground font-medium">Products Subtotal:</span>
                        <span className="text-sm font-black text-foreground">₹{rawTotal.toFixed(2)}</span>
                    </div>
                </div>
            </FormSection>

            <FormSection title="Discount & Financial Settlement">

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Discount Input */}
                    <div>
                        <FormLabel>
                            Discount (₹)
                        </FormLabel>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                                ₹
                            </span>
                            <Input
                                type="text"
                                placeholder="0.00"
                                {...register("discount", {
                                    valueAsNumber: true,
                                    onChange: (e) => {
                                        const val = Number(e.target.value) || 0;
                                        setValue("discount", val, { shouldValidate: true });
                                    },
                                })}
                                className={`pl-7 ${errors.discount ? "border-destructive" : ""}`}
                            />
                        </div>
                        {errors.discount && (
                            <FieldError>
                                {errors.discount.message}
                            </FieldError>
                        )}
                    </div>

                    {/* Net Payable Display - Live Updated */}
                    <div>
                        <FormLabel>
                            Net Invoice Total (₹)
                        </FormLabel>
                        <div className="h-9 px-3 rounded-md bg-muted/60 border border-border/60 flex items-center justify-between text-xs font-black text-primary">
                            <span>Grand Total:</span>
                            <span className="text-sm">₹{grandTotal.toFixed(2)}</span>
                        </div>
                    </div>

                    {/* Transaction Mode (When Paid) */}
                    <div>
                        <FormLabel>
                            Payment Mode {watchedIsPaid && <span className="text-destructive">*</span>}
                        </FormLabel>
                        <Controller
                            name="transactionMode"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    disabled={!watchedIsPaid}
                                    value={field.value || undefined}
                                    onValueChange={(val) => {
                                        clearErrors("transactionMode");
                                        field.onChange(val);
                                    }}
                                >
                                    <SelectTrigger
                                        className={
                                            !watchedIsPaid
                                                ? "bg-muted/40 cursor-not-allowed opacity-60"
                                                : errors.transactionMode
                                                    ? "border-destructive"
                                                    : ""
                                        }
                                    >
                                        <SelectValue placeholder={watchedIsPaid ? "Select Mode" : "N/A (Credit)"} />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl border-border/80">
                                        {PAYMENT_MODES.map((m) => (
                                            <SelectItem key={m} value={m} className="text-xs py-1.5 cursor-pointer">
                                                {m}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.transactionMode && (
                            <FieldError>
                                {errors.transactionMode.message}
                            </FieldError>
                        )}
                    </div>
                </div>

                {/* Mark as Paid Toggle Checkbox */}
                <div className="p-3.5 rounded-xl border border-border/70 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <input
                            type="checkbox"
                            id="isPaid"
                            {...register("isPaid")}
                            onChange={(e) => {
                                const checked = e.target.checked;
                                setValue("isPaid", checked, { shouldValidate: true });
                                if (!checked) {
                                    setValue("transactionMode", undefined, { shouldValidate: true });
                                    clearErrors("transactionMode");
                                } else {
                                    setValue("transactionMode", "Cash", { shouldValidate: true });
                                }
                            }}
                            className="size-4 mt-0.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
                        />
                        <div>
                            <FormLabel htmlFor="isPaid" className="mb-0 cursor-pointer">
                                Payment Received Immediately (Mark as Paid)
                            </FormLabel>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                If checked, an immediate Cash/Online Credit transaction is created. If left unchecked, the
                                bill remains on credit and accumulates to customer receivable debt.
                            </p>
                        </div>
                    </div>

                    <span
                        className={`text-xs font-bold px-3 py-1 rounded-full shrink-0 ${watchedIsPaid
                            ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                            : "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                            }`}
                    >
                        {watchedIsPaid ? "Payment Settled (PAID)" : "Credit Sale (UNPAID)"}
                    </span>
                </div>

                {/* Real-Time Settlement Simulation Card */}
                {settlementPreview && (
                    <div className="p-4 rounded-xl border border-border/80 bg-card/70 space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-foreground pb-1 border-b border-border/50">
                            <HiOutlineInformationCircle className="size-4 text-primary" />
                            <span>Ledger Settlement Impact Simulation</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                            <div>
                                <span className="text-[10px] text-muted-foreground block">Prior Receivable</span>
                                <span className="font-semibold text-foreground">
                                    ₹{settlementPreview.initialRec.toFixed(2)}
                                </span>
                            </div>

                            {settlementPreview.payableOffset > 0 && (
                                <div>
                                    <span className="text-[10px] text-muted-foreground block">Offset Against Advance</span>
                                    <span className="font-semibold text-emerald-600">
                                        -₹{settlementPreview.payableOffset.toFixed(2)}
                                    </span>
                                </div>
                            )}

                            <div>
                                <span className="text-[10px] text-muted-foreground block">
                                    {watchedIsPaid ? "Cash/Bank Inflow" : "Added to Debt"}
                                </span>
                                <span
                                    className={`font-bold ${watchedIsPaid ? "text-emerald-600" : "text-amber-600"}`}
                                >
                                    {watchedIsPaid
                                        ? `+₹${settlementPreview.paidAmount.toFixed(2)}`
                                        : `+₹${settlementPreview.addedToRec.toFixed(2)}`}
                                </span>
                            </div>

                            <div>
                                <span className="text-[10px] text-muted-foreground block">New Final Receivable</span>
                                <span className="font-bold text-foreground">
                                    ₹{settlementPreview.finalCustRec.toFixed(2)}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </FormSection>

            <FormSection title="Remarks & Dispatch Notes (Optional)" description="Max 250 characters">
                <div>
                    <Textarea
                        rows={2}
                        maxLength={250}
                        placeholder="Add notes regarding transport, payment promises, or vehicle numbers..."
                        {...register("remark")}
                        aria-invalid={Boolean(errors.remark)}
                    />
                    {errors.remark && (
                        <FieldError>
                            {errors.remark.message}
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
                            <span>{isEditMode ? "Updating Invoice..." : "Generating Invoice..."}</span>
                        </>
                    ) : (
                        <>
                            <HiOutlineCheck className="size-4" />
                            <span>{isEditMode ? "Update Sale Bill" : "Save & Generate Invoice"}</span>
                        </>
                    )}
                </Button>
            </FormActions>
        </form>
    );
};

// =========================================================================
// MAIN PAGE COMPONENT: SALE TABS & INVOICE PREVIEW MODAL
// =========================================================================
export const Sale = ({ defaultTab = "invoices" }) => {
    const { sells, editingSell, setEditingSell } = useSale();
    const [activeTab, setActiveTab] = useState(defaultTab === "add" ? "form" : "invoices");
    const [viewingInvoice, setViewingInvoice] = useState(null);

    const isEditMode = Boolean(editingSell && (editingSell._id || editingSell.id));
    console.log(viewingInvoice);
    // Handle Edit from AgGrid
    const handleEditFromGrid = useCallback(
        (sell) => {
            setEditingSell(sell);
            setActiveTab("form");
        },
        [setEditingSell]
    );


    // Handle form success/cancel
    const handleFormBack = useCallback(() => {
        setEditingSell(null);
        setActiveTab("invoices");
    }, [setEditingSell]);

    // Sync defaultTab if changed via router
    useEffect(() => {
        if (defaultTab === "add") {
            setActiveTab("form");
        } else if (defaultTab === "invoices") {
            setActiveTab("invoices");
        }
    }, [defaultTab]);

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Sales & Invoices"
                badge={`${sells.length} Bills`}
                description="Manage sales billing, dynamic line items, inventory deduction, and customer ledgers."
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={(tab) => {
                            if (tab === "invoices" && isEditMode) setEditingSell(null);
                            setActiveTab(tab);
                        }}
                        items={[
                            { value: "invoices", label: "Invoices List", count: sells.length },
                            isEditMode
                                ? { value: "form", label: "Edit Invoice", status: "Editing" }
                                : { value: "form", label: "Add Invoice" },
                        ]}
                    />
                }
            />

            {/* Main Content */}
            {activeTab === "invoices" ? (
                <InvoicesList
                    onEditInvoice={handleEditFromGrid}
                    onViewInvoice={(invoice) => setViewingInvoice(invoice)}
                />
            ) : (
                <AddInvoiceForm
                    key={editingSell?._id || editingSell?.id || "create"}
                    onCancel={handleFormBack}
                    onSuccess={handleFormBack}
                />
            )}

            {/* View & Print Invoice Modal */}
            <Dialog open={Boolean(viewingInvoice)} onOpenChange={(open) => !open && setViewingInvoice(null)}>
                <DialogContent
                    style={{ maxWidth: "940px", width: "95vw" }}
                    className="!max-w-[940px] sm:!max-w-[940px] p-0 border-0 bg-transparent shadow-none px-2 sm:px-0"
                >
                    {viewingInvoice && (
                        <SaleInvoice sell={viewingInvoice} onClose={() => setViewingInvoice(null)} />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default Sale;
