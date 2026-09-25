import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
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
    HiOutlineUser,
    HiOutlineCreditCard,
    HiOutlineCurrencyRupee,
    HiOutlineMapPin,
    HiOutlinePhone,
    HiOutlineEye,
    HiOutlineShoppingBag,
    HiOutlineInformationCircle,
    HiOutlineCheckCircle,
    HiOutlineClock,
    HiOutlineExclamationTriangle,
    HiOutlineDocumentText,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import { usePurchase } from "../purchaseContext";
import { useAuth } from "@/features/auth/authContext";
import { customerService } from "@/features/customer/customer.service";
import { productService } from "@/features/production/product.service";
import { exportToExcel } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { formatDateToISO } from "@/utils/dateUtils";
import { purchaseSchema } from "@/validations/purchase.schema";
import { BILL_TYPES, PAYMENT_MODES } from "@/validations/constants";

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
import { Dialog, DialogContent } from "@/components/ui/dialog";
import PurchaseInvoice from "./PurchaseInvoice";

const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000; // 48 Hours

const DEFAULT_LINE_ITEM = {
    productName: "",
    amount: 1,
    rate: 0,
    cgst: 9,
    sgst: 9,
};

// =========================================================================
// KPI SUMMARY CARDS
// =========================================================================
const PurchaseKpiCards = ({ purchases = [] }) => {
    const stats = useMemo(() => {
        const totalCount = purchases.length;
        let totalSpent = 0;
        let paidAmount = 0;
        let unpaidAmount = 0;
        let paidCount = 0;
        let unpaidCount = 0;
        let gstBillsCount = 0;

        for (const p of purchases) {
            const amt = Number(p.totalAmount) || 0;
            totalSpent += amt;
            if (p.isPaid) {
                paidAmount += amt;
                paidCount += 1;
            } else {
                unpaidAmount += amt;
                unpaidCount += 1;
            }
            if (p.billType === "GST") {
                gstBillsCount += 1;
            }
        }

        return {
            totalCount,
            totalSpent,
            paidAmount,
            paidCount,
            unpaidAmount,
            unpaidCount,
            gstBillsCount,
        };
    }, [purchases]);

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* 1. Total Bills */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-2xs flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block truncate">
                        Total Purchase Bills
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-foreground mt-0.5 truncate">
                        {stats.totalCount}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1 truncate">
                        {stats.gstBillsCount} GST • {stats.totalCount - stats.gstBillsCount} Normal
                    </p>
                </div>
                <div className="size-9 sm:size-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
                    <HiOutlineReceiptPercent className="size-5" />
                </div>
            </div>

            {/* 2. Total Procurement Spend */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-2xs flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block truncate">
                        Total Purchases
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-foreground mt-0.5 truncate">
                        ₹{stats.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </h3>
                    <p className="text-[11px] text-purple-600 dark:text-purple-400 mt-1 font-medium truncate">
                        Gross procurement volume
                    </p>
                </div>
                <div className="size-9 sm:size-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-600 flex items-center justify-center shrink-0">
                    <HiOutlineCurrencyRupee className="size-5" />
                </div>
            </div>

            {/* 3. Settled & Paid Out */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-2xs flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block truncate">
                        Paid Out
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                        ₹{stats.paidAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1 truncate">
                        {stats.paidCount} settled bills
                    </p>
                </div>
                <div className="size-9 sm:size-10 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-600 flex items-center justify-center shrink-0">
                    <HiOutlineCheckCircle className="size-5" />
                </div>
            </div>

            {/* 4. Accounts Payable */}
            <div className="bg-card border border-border/80 rounded-xl p-3.5 sm:p-4 shadow-2xs flex items-center justify-between">
                <div className="min-w-0 flex-1 pr-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block truncate">
                        Payable / Credit
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-rose-600 dark:text-rose-400 mt-0.5 truncate">
                        ₹{stats.unpaidAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </h3>
                    <p className="text-[11px] text-rose-500 font-medium mt-1 truncate">
                        {stats.unpaidCount} credit payables
                    </p>
                </div>
                <div className="size-9 sm:size-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 flex items-center justify-center shrink-0">
                    <HiOutlineClock className="size-5" />
                </div>
            </div>
        </div>
    );
};

// =========================================================================
// TAB 1: BILLS LIST (AG GRID TABLE)
// =========================================================================
const BillsList = ({ onAddNew, onEditBill, onViewBill }) => {
    const { purchases, isLoading, getPurchases, deletePurchase, dateRange, setDateRange } = usePurchase();
    const { user } = useAuth();

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [statusFilter, setStatusFilter] = useState("ALL"); // ALL | PAID | UNPAID
    const [typeFilter, setTypeFilter] = useState("ALL"); // ALL | Normal | GST

    // Filtered purchases based on status and bill type
    const filteredPurchases = useMemo(() => {
        return purchases.filter((p) => {
            if (statusFilter === "PAID" && !p.isPaid) return false;
            if (statusFilter === "UNPAID" && p.isPaid) return false;
            if (typeFilter !== "ALL" && p.billType !== typeFilter) return false;
            return true;
        });
    }, [purchases, statusFilter, typeFilter]);

    // Handle delete confirmation
    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setIsDeleting(true);
        try {
            await deletePurchase(deleteTarget._id || deleteTarget.id);
            toast.success("Purchase bill deleted successfully", {
                description: `Bill #${String(deleteTarget._id).slice(-8).toUpperCase()} has been deleted and ledger changes reverted.`,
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
        if (!purchases.length) {
            toast.info("No purchase records to export.");
            return;
        }
        setIsExporting(true);
        try {
            const exportData = purchases.map((p, idx) => {
                const customer = p.custId || {};
                const supplierName =
                    customer.customerType === "Party"
                        ? customer.companyName || customer.ownerName || "Supplier Party"
                        : customer.farmerName || "Supplier Farmer";

                const itemsSummary = (p.products || [])
                    .map((item) => {
                        const name = item.productName || "Item";
                        const tax = p.billType === "GST" ? ` (${item.cgst}% CGST, ${item.sgst}% SGST)` : "";
                        return `${name} - Qty: ${item.amount} @ ₹${item.rate}${tax}`;
                    })
                    .join("; ");

                return {
                    sr: idx + 1,
                    billId: String(p._id || "").slice(-8).toUpperCase(),
                    date: p.date ? new Date(p.date).toLocaleDateString("en-IN") : "",
                    supplier: supplierName,
                    supplierType: customer.customerType || "Supplier",
                    contact: customer.contact || "N/A",
                    billType: p.billType || "Normal",
                    items: itemsSummary,
                    discount: Number(p.discount || 0).toFixed(2),
                    totalAmount: Number(p.totalAmount || 0).toFixed(2),
                    status: p.isPaid ? `Paid (${p.transactionMode || "Cash"})` : "Unpaid / Credit",
                    createdBy: p.createdBy?.name || "N/A",
                };
            });

            await exportToExcel({
                data: exportData,
                columns: [
                    { header: "#", key: "sr", width: 8 },
                    { header: "Bill ID", key: "billId", width: 14 },
                    { header: "Date", key: "date", width: 14 },
                    { header: "Supplier Name", key: "supplier", width: 25 },
                    { header: "Supplier Type", key: "supplierType", width: 16 },
                    { header: "Contact", key: "contact", width: 16 },
                    { header: "Bill Type", key: "billType", width: 14 },
                    { header: "Line Items", key: "items", width: 40 },
                    { header: "Discount (₹)", key: "discount", width: 14 },
                    { header: "Grand Total (₹)", key: "totalAmount", width: 16 },
                    { header: "Payment Status", key: "status", width: 18 },
                    { header: "Recorded By", key: "createdBy", width: 18 },
                ],
                fileName: `Purchase_Bills_${dateRange.startDate}_to_${dateRange.endDate}.xlsx`,
                sheetName: "Purchase Bills",
                title: `SWARA ENTERPRISES - PROCUREMENT & PURCHASE DIRECTORY (${dateRange.startDate} to ${dateRange.endDate})`,
            });
            toast.success("Excel sheet generated successfully!");
        } catch (err) {
            toast.error("Export failed", { description: err.message });
        } finally {
            setIsExporting(false);
        }
    };

    // AG Grid Column Definitions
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
                width: 40,
                minWidth: 40,
                maxWidth: 40,
                suppressMenu: true,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "font-mono text-muted-foreground justify-center text-center",
            },

            // 2. Actions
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
                    const bill = params.data;
                    if (!bill) return null;

                    const billTime = new Date(bill.createdAt || bill.date).getTime();
                    const isWithin48h = Date.now() - billTime <= MAX_EDIT_WINDOW_MS;
                    const creatorId = bill.createdBy?._id || bill.createdBy;
                    const isCreator = String(creatorId) === String(user?._id || user?.id) || user?.role === "Admin";
                    const canEdit = isWithin48h && isCreator;

                    return (
                        <div className="flex items-center justify-center gap-1 h-full">
                            {/* View / Print */}
                            <button
                                type="button"
                                onClick={() => onViewBill(bill)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary hover:text-primary/80 transition-colors cursor-pointer"
                                title="View / Print Bill"
                                aria-label="View / Print Bill"
                            >
                                <HiOutlineEye className="w-4 h-4" />
                            </button>

                            {/* Edit */}
                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => onEditBill(bill)}
                                className={`p-1.5 rounded-md transition-colors ${canEdit
                                    ? "hover:bg-amber-500/10 text-amber-600 hover:text-amber-700 cursor-pointer"
                                    : "opacity-30 text-muted-foreground cursor-not-allowed"
                                    }`}
                                title={canEdit ? "Edit Bill (Within 48h)" : "Bill locked (after 48 hours)"}
                                aria-label="Edit Bill"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>

                            {/* Delete */}
                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => setDeleteTarget(bill)}
                                className={`p-1.5 rounded-md transition-colors ${canEdit
                                    ? "hover:bg-rose-500/10 text-rose-600 hover:text-rose-700 cursor-pointer"
                                    : "opacity-30 text-muted-foreground cursor-not-allowed"
                                    }`}
                                title={canEdit ? "Delete Bill" : "Cannot delete locked bill"}
                                aria-label="Delete Bill"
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
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const id = String(params.value || "").slice(-8).toUpperCase();
                    return (
                        <span className="font-mono text-xs font-bold text-foreground">
                            #{id}
                        </span>
                    );
                },
            },

            // 4. Date
            {
                headerName: "Date",
                field: "date",
                width: 120,
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs font-medium text-muted-foreground",
                valueFormatter: (params) => {
                    if (!params.value) return "N/A";
                    return new Date(params.value).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    });
                },
            },

            // 5. Supplier
            {
                headerName: "Supplier",
                field: "custId",
                minWidth: 200,
                flex: 1,
                sortable: true,
                cellRenderer: (params) => {
                    const customer = params.value || {};
                    const name =
                        customer.customerType === "Party"
                            ? customer.companyName || customer.ownerName || "Party Vendor"
                            : customer.farmerName || "Farmer Vendor";
                    const isParty = customer.customerType === "Party";

                    return (
                        <div className="flex gap-2 leading-tight py-1">
                            <div className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                                {isParty ? "P" : "F"}
                            </div>
                            <div className="truncate">
                                <span className="font-bold text-xs text-foreground block truncate">
                                    {name}
                                </span>
                                <span className="text-[11px] text-muted-foreground truncate block">
                                    {customer.contact || customer.address || (isParty ? "Party" : "Farmer")}
                                </span>
                            </div>
                        </div>
                    );
                },
            },

            // 6. Bill Type
            {
                headerName: "Bill Type",
                field: "billType",
                width: 130,
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isGst = params.value === "GST";
                    return (
                        <span
                            className={`inline-flex items-center px-3 py-0.5 rounded-md text-xs font-medium tracking-wide uppercase ${isGst
                                ? "bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/30"
                                : "bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/20"
                                }`}
                        >
                            {params.value || "Normal"}
                        </span>
                    );
                },
            },

            // 7. Products summary
            {
                headerName: "Items",
                field: "products",
                minWidth: 180,
                flex: 1,
                cellRenderer: (params) => {
                    const products = Array.isArray(params.value) ? params.value : [];
                    if (products.length === 0) return <span className="text-muted-foreground text-xs">No items</span>;

                    const firstProd = products[0]?.productName || "Product";
                    const count = products.length;

                    return (
                        <div className="flex items-center gap-1.5 py-1 text-xs">
                            <span className="font-medium text-foreground truncate max-w-[140px]">
                                {firstProd}
                            </span>
                            {count > 1 && (
                                <span className="text-[10px] font-semibold bg-muted px-1.5 py-0.5 rounded-md text-muted-foreground shrink-0">
                                    +{count - 1} more
                                </span>
                            )}
                        </div>
                    );
                },
            },

            // 8. Discount
            {
                headerName: "Discount (₹)",
                field: "discount",
                width: 140,
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs font-medium text-muted-foreground",
                valueFormatter: (params) => {
                    const val = Number(params.value || 0);
                    return val > 0
                        ? `₹${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : "—";
                },
            },

            // 9. Total Amount
            {
                headerName: "Total (₹)",
                field: "totalAmount",
                width: 140,
                sortable: true,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs font-semibold text-foreground tracking-wider",
                valueFormatter: (params) => {
                    const val = Number(params.value || 0);
                    return `${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                },
            },

            // 10. Payment Status
            {
                headerName: "Payment Status",
                field: "isPaid",
                width: 170,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isPaid = params.value;
                    const mode = params.data?.transactionMode || "Cash";
                    return (
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all select-none ${isPaid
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
        [user, onEditBill, onViewBill]
    );

    return (
        <div className="w-full space-y-3">
            {/* KPI Cards */}
            <PurchaseKpiCards purchases={purchases} />

            {/* Filter Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-xl border border-border/70 bg-card/60">
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full md:w-auto">
                    <DateFilter
                        value={dateRange}
                        onChange={(newRange) => {
                            setDateRange(newRange);
                            getPurchases(newRange);
                        }}
                    />

                    {/* Status Filter */}
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="h-9 text-xs font-semibold bg-card border-border/80 rounded-lg w-full sm:w-[140px]">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl border-border/80">
                            <SelectItem value="ALL" className="text-xs py-1.5 cursor-pointer">
                                All Statuses
                            </SelectItem>
                            <SelectItem value="PAID" className="text-xs py-1.5 cursor-pointer text-emerald-600 font-semibold">
                                Paid Bills
                            </SelectItem>
                            <SelectItem value="UNPAID" className="text-xs py-1.5 cursor-pointer text-red-600 font-semibold">
                                Unpaid / Credit
                            </SelectItem>
                        </SelectContent>
                    </Select>

                    {/* Bill Type Filter */}
                    <Select value={typeFilter} onValueChange={setTypeFilter}>
                        <SelectTrigger className="h-9 text-xs font-semibold bg-card border-border/80 rounded-lg w-full sm:w-[130px]">
                            <SelectValue placeholder="Bill Type" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl border-border/80">
                            <SelectItem value="ALL" className="text-xs py-1.5 cursor-pointer">
                                All Bill Types
                            </SelectItem>
                            <SelectItem value="Normal" className="text-xs py-1.5 cursor-pointer font-medium">
                                Normal Bills
                            </SelectItem>
                            <SelectItem value="GST" className="text-xs py-1.5 cursor-pointer text-purple-600 font-semibold">
                                GST Bills
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Table with Toolbar */}
            <AgGridTable
                rowData={filteredPurchases}
                columnDefs={columnDefs}
                isLoading={isLoading}
                searchPlaceholder="Search bills by supplier, ID, or item..."
                enableSearch={true}
                enableExport={false}
                pagination={true}
                pageSize={15}
                pageSizeOptions={[10, 15, 25, 50, 100]}
                height="calc(100vh - 280px)"
                noRowsMessage="No purchase bills found for this date range."
                toolbarActions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => getPurchases(dateRange)}
                                disabled={isLoading}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs w-full sm:w-auto"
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
                                disabled={isExporting || purchases.length === 0}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs w-full sm:w-auto"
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

                        <Button
                            type="button"
                            size="sm"
                            onClick={onAddNew}
                            className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                        >
                            <HiOutlinePlus className="w-4 h-4" />
                            <span>Add Purchase Bill</span>
                        </Button>
                    </div>
                }
            />

            {/* Delete Alert Dialog */}
            <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent className="max-w-md rounded-2xl border-border/80">
                    <AlertDialogHeader>
                        <div className="size-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center mb-2">
                            <HiOutlineExclamationTriangle className="size-6" />
                        </div>
                        <AlertDialogTitle className="text-base font-bold text-foreground">
                            Delete Purchase Bill #{String(deleteTarget?._id || "").slice(-8).toUpperCase()}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
                            This will reverse the financial ledger entries and delete any associated payment transaction.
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
// TAB 2: ADD / EDIT PURCHASE BILL FORM
// =========================================================================
const AddBillForm = ({ onCancel, onSuccess }) => {
    const { editingPurchase, setEditingPurchase, addPurchase, updatePurchase } = usePurchase();
    const isEditMode = Boolean(editingPurchase && (editingPurchase._id || editingPurchase.id));

    // Customers (Suppliers) & Products async state
    const [customers, setCustomers] = useState([]);
    const [productsCatalog, setProductsCatalog] = useState([]);
    const [loadingData, setLoadingData] = useState(true);

    useEffect(() => {
        let isMounted = true;
        const loadFormData = async () => {
            setLoadingData(true);
            try {
                const [custRes, prodRes] = await Promise.all([
                    customerService.getCustomerList(),
                    productService.getAllProducts().catch(() => ({ data: { data: [] } })),
                ]);

                if (!isMounted) return;

                const custList = custRes?.data?.data?.customers || custRes?.data?.data || [];
                setCustomers(Array.isArray(custList) ? custList : []);

                const prodList = prodRes?.data?.data?.products || prodRes?.data?.data || [];
                setProductsCatalog(Array.isArray(prodList) ? prodList : []);
            } catch (error) {
                console.error("Failed to load purchase form dependencies:", error);
                toast.error("Failed to load suppliers/products");
            } finally {
                if (isMounted) setLoadingData(false);
            }
        };

        loadFormData();
        return () => {
            isMounted = false;
        };
    }, []);

    // Form setup with Zod resolver
    const {
        control,
        register,
        handleSubmit,
        reset,
        setValue,
        clearErrors,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(purchaseSchema),
        defaultValues: {
            date: formatDateToISO(new Date()),
            custId: "",
            billType: "Normal",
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

    // Reactive subscriptions for real-time auto calculation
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
    const watchedBillType = useWatch({
        control,
        name: "billType",
        defaultValue: "Normal",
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

    const isGst = watchedBillType === "GST";

    // Populate form in edit mode
    useEffect(() => {
        if (isEditMode && editingPurchase) {
            const billDate = editingPurchase.date
                ? formatDateToISO(new Date(editingPurchase.date))
                : formatDateToISO(new Date());

            const formattedItems = (editingPurchase.products || []).map((item) => ({
                productName: item.productName || "",
                amount: Number(item.amount || 1),
                rate: Number(item.rate || 0),
                cgst: Number(item.cgst ?? 9),
                sgst: Number(item.sgst ?? 9),
            }));

            reset({
                date: billDate,
                custId: String(editingPurchase.custId?._id || editingPurchase.custId || ""),
                billType: editingPurchase.billType || "Normal",
                products: formattedItems.length > 0 ? formattedItems : [{ ...DEFAULT_LINE_ITEM }],
                discount: Number(editingPurchase.discount || 0),
                isPaid: Boolean(editingPurchase.isPaid),
                transactionMode: editingPurchase.isPaid ? editingPurchase.transactionMode : undefined,
                remark: editingPurchase.remark || "",
            });
        }
    }, [isEditMode, editingPurchase, reset]);

    // Selected supplier
    const selectedCustomer = useMemo(() => {
        return customers.find((c) => String(c._id || c.id) === String(watchedCustId)) || null;
    }, [customers, watchedCustId]);

    // Real-time calculation of item breakdown, tax, and grand total
    const { subTotalSum, totalCgstSum, totalSgstSum, rawTotal, grandTotal } = useMemo(() => {
        let sub = 0;
        let cgst = 0;
        let sgst = 0;

        if (Array.isArray(watchedProducts)) {
            for (const item of watchedProducts) {
                const amount = Number(item?.amount) || 0;
                const rate = Number(item?.rate) || 0;
                const itemSub = amount * rate;
                sub += itemSub;

                if (isGst) {
                    const cRate = Number(item?.cgst) || 0;
                    const sRate = Number(item?.sgst) || 0;
                    cgst += (itemSub * cRate) / 100;
                    sgst += (itemSub * sRate) / 100;
                }
            }
        }

        const gross = Number((sub + cgst + sgst).toFixed(2));
        const disc = Number((Number(watchedDiscount) || 0).toFixed(2));
        const net = Math.max(0, Number((gross - disc).toFixed(2)));

        return {
            subTotalSum: Number(sub.toFixed(2)),
            totalCgstSum: Number(cgst.toFixed(2)),
            totalSgstSum: Number(sgst.toFixed(2)),
            rawTotal: gross,
            grandTotal: net,
        };
    }, [watchedProducts, watchedDiscount, isGst]);

    // Real-time financial settlement simulation
    const settlementPreview = useMemo(() => {
        if (!selectedCustomer) return null;

        const initialRec = Number(selectedCustomer.receivableAmount || 0);
        const initialPay = Number(selectedCustomer.payableAmount || 0);
        const billTotal = grandTotal;

        let finalCustRec = initialRec;
        let finalCustPay = initialPay;
        let offsetAmount = 0;

        if (initialRec > 0) {
            offsetAmount = Math.min(initialRec, billTotal);
            finalCustRec = Number((initialRec - offsetAmount).toFixed(2));
            const remaining = Number((billTotal - offsetAmount).toFixed(2));

            if (!watchedIsPaid) {
                finalCustPay = Number((initialPay + remaining).toFixed(2));
            }
        } else {
            if (!watchedIsPaid) {
                finalCustPay = Number((initialPay + billTotal).toFixed(2));
            }
        }

        return {
            initialRec,
            initialPay,
            offsetAmount,
            finalCustRec,
            finalCustPay,
        };
    }, [selectedCustomer, grandTotal, watchedIsPaid]);

    // Form submission
    const onSubmit = async (values) => {
        try {
            const cleanedProducts = values.products.map((item) => ({
                productName: String(item.productName || "").trim(),
                amount: Number(Number(item.amount || 0).toFixed(2)),
                rate: Number(Number(item.rate || 0).toFixed(2)),
                cgst: values.billType === "GST" ? Number(item.cgst ?? 0) : undefined,
                sgst: values.billType === "GST" ? Number(item.sgst ?? 0) : undefined,
            }));

            const payload = {
                date: values.date,
                custId: values.custId,
                billType: values.billType,
                products: cleanedProducts,
                discount: Number(Number(values.discount || 0).toFixed(2)),
                isPaid: Boolean(values.isPaid),
                transactionMode: values.isPaid ? values.transactionMode : undefined,
                remark: values.remark ? String(values.remark).trim() : undefined,
            };

            if (isEditMode) {
                const purchaseId = editingPurchase._id || editingPurchase.id;
                await updatePurchase(purchaseId, payload);
                toast.success("Purchase bill updated successfully!", {
                    description: `Bill #${String(purchaseId).slice(-8).toUpperCase()} has been modified.`,
                });
                setEditingPurchase(null);
            } else {
                await addPurchase(payload);
                toast.success("Purchase bill recorded successfully!", {
                    description: `Bill created for ${selectedCustomer?.farmerName || selectedCustomer?.companyName || "supplier"}.`,
                });
            }
            onSuccess();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        }
    };

    const handleReset = () => {
        if (isEditMode && editingPurchase) {
            reset();
        } else {
            reset({
                date: formatDateToISO(new Date()),
                custId: "",
                billType: "Normal",
                products: [{ ...DEFAULT_LINE_ITEM }],
                discount: 0,
                isPaid: false,
                transactionMode: undefined,
                remark: "",
            });
        }
        clearErrors();
        toast.info("Purchase form has been reset");
    };

    if (loadingData) {
        return (
            <div className="flex flex-col items-center justify-center p-8 sm:p-12 space-y-3 bg-card rounded-2xl border border-border/80">
                <CgSpinner className="size-8 animate-spin text-primary" />
                <p className="text-xs font-semibold text-muted-foreground text-center">
                    Loading suppliers and products directory...
                </p>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-5 pb-8" noValidate>
            {/* Header Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl border border-border/70 bg-card/60">
                <div>
                    <h2 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2 flex-wrap">
                        <span>{isEditMode ? "Edit Purchase Bill" : "Generate Purchase Bill"}</span>
                        {isEditMode && (
                            <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                                #{String(editingPurchase?._id || "").slice(-8).toUpperCase()}
                            </span>
                        )}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        {isEditMode
                            ? "Modify line items, prices, and tax breakdown (allowed within 48h of bill generation)."
                            : "Record procurement of goods, calculate GST breakdown, and update supplier payable balances."}
                    </p>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onCancel}
                        className="h-8 px-3 text-xs gap-1.5 cursor-pointer w-full sm:w-auto justify-center"
                    >
                        <HiOutlineArrowLeft className="size-3.5" />
                        <span>Cancel & Back</span>
                    </Button>
                </div>
            </div>

            {/* SECTION 1: SUPPLIER & BILL CONFIGURATION */}
            <div className="p-3.5 sm:p-5 rounded-2xl border border-border/80 bg-card space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                    <HiOutlineUser className="size-4 text-primary" />
                    <span>1. Bill & Supplier Information</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                    {/* Bill Date */}
                    <div>
                        <label className="text-xs font-bold text-foreground block mb-1.5">
                            Purchase Date <span className="text-rose-500">*</span>
                        </label>
                        <Input
                            type="date"
                            {...register("date")}
                            max={formatDateToISO(new Date())}
                            className="h-9 text-xs"
                        />
                        {errors.date && (
                            <p className="text-[11px] text-rose-500 font-medium mt-1">
                                {errors.date.message}
                            </p>
                        )}
                    </div>

                    {/* Supplier Select */}
                    <div>
                        <label className="text-xs font-bold text-foreground block mb-1.5">
                            Supplier / Vendor <span className="text-rose-500">*</span>
                        </label>
                        <Controller
                            control={control}
                            name="custId"
                            render={({ field }) => (
                                <Select
                                    value={field.value || ""}
                                    onValueChange={field.onChange}
                                >
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="Select Supplier / Party" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-64">
                                        {customers.map((c) => {
                                            const name =
                                                c.customerType === "Party"
                                                    ? c.companyName || c.ownerName || "Party Vendor"
                                                    : c.farmerName || "Farmer Vendor";
                                            return (
                                                <SelectItem
                                                    key={c._id || c.id}
                                                    value={String(c._id || c.id)}
                                                    className="text-xs cursor-pointer py-1.5"
                                                >
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-semibold">{name}</span>
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                                            {c.customerType || "Supplier"}
                                                        </span>
                                                        {c.contact && (
                                                            <span className="text-[10px] text-muted-foreground">
                                                                ({c.contact})
                                                            </span>
                                                        )}
                                                    </div>
                                                </SelectItem>
                                            );
                                        })}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.custId && (
                            <p className="text-[11px] text-rose-500 font-medium mt-1">
                                {errors.custId.message}
                            </p>
                        )}
                    </div>

                    {/* Bill Type (Normal / GST) */}
                    <div className="sm:col-span-2 lg:col-span-1">
                        <label className="text-xs font-bold text-foreground block mb-1.5">
                            Bill Type <span className="text-rose-500">*</span>
                        </label>
                        <Controller
                            control={control}
                            name="billType"
                            render={({ field }) => (
                                <Select
                                    value={field.value || "Normal"}
                                    onValueChange={field.onChange}
                                >
                                    <SelectTrigger className="h-9 text-xs font-semibold">
                                        <SelectValue placeholder="Select Bill Type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Normal" className="text-xs cursor-pointer py-1.5 font-medium">
                                            Normal Bill (Non-GST)
                                        </SelectItem>
                                        <SelectItem value="GST" className="text-xs cursor-pointer py-1.5 font-bold text-purple-600">
                                            GST Bill (CGST + SGST)
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.billType && (
                            <p className="text-[11px] text-rose-500 font-medium mt-1">
                                {errors.billType.message}
                            </p>
                        )}
                    </div>
                </div>

                {/* Selected Supplier Snapshot Info */}
                {selectedCustomer && (
                    <div className="p-3 bg-muted/40 rounded-xl border border-border/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                                {selectedCustomer.customerType === "Party" ? "P" : "F"}
                            </div>
                            <div className="min-w-0">
                                <p className="font-bold text-foreground truncate">
                                    {selectedCustomer.companyName || selectedCustomer.farmerName}
                                </p>
                                <p className="text-[11px] text-muted-foreground flex items-center gap-2 truncate">
                                    <span>{selectedCustomer.contact || "No phone"}</span>
                                    <span>•</span>
                                    <span>{selectedCustomer.address || "No address"}</span>
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 sm:gap-4 w-full sm:w-auto text-left sm:text-right border-t sm:border-t-0 border-border/60 pt-2 sm:pt-0 shrink-0">
                            <div>
                                <span className="text-[10px] text-muted-foreground uppercase font-bold block truncate">
                                    Company Payable
                                </span>
                                <span className="font-bold text-rose-600 text-xs">
                                    ₹{Number(selectedCustomer.payableAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                                </span>
                            </div>
                            <div>
                                <span className="text-[10px] text-muted-foreground uppercase font-bold block truncate">
                                    Advance (Receivable)
                                </span>
                                <span className="font-bold text-emerald-600 text-xs">
                                    ₹{Number(selectedCustomer.receivableAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* SECTION 2: LINE ITEMS */}
            <div className="p-3.5 sm:p-5 rounded-2xl border border-border/80 bg-card space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <HiOutlineShoppingBag className="size-4 text-primary" />
                        <span>2. Purchase Line Items</span>
                        <span className="text-[10px] font-semibold bg-primary/10 text-primary px-2 py-0.5 rounded-full lowercase">
                            {fields.length} {fields.length === 1 ? "item" : "items"}
                        </span>
                    </h3>

                    <div className="text-[11px] text-muted-foreground hidden sm:block">
                        Line totals and subtotal calculate automatically as you type
                    </div>
                </div>

                {/* Line Items Cards / List */}
                <div className="space-y-3">
                    {fields.map((fieldItem, index) => {
                        const currentItem = watchedProducts[index] || {};
                        const amount = Number(currentItem.amount) || 0;
                        const rate = Number(currentItem.rate) || 0;
                        const subTotal = Number((amount * rate).toFixed(2));
                        const cgstRate = isGst ? Number(currentItem.cgst) || 0 : 0;
                        const sgstRate = isGst ? Number(currentItem.sgst) || 0 : 0;
                        const cgstAmount = (subTotal * cgstRate) / 100;
                        const sgstAmount = (subTotal * sgstRate) / 100;
                        const lineTotal = Number((subTotal + cgstAmount + sgstAmount).toFixed(2));
                        const itemError = errors.products?.[index];

                        return (
                            <div
                                key={fieldItem.id}
                                className="p-3.5 sm:p-4 rounded-xl border border-border/70 bg-muted/20 space-y-3 transition-colors hover:border-border"
                            >
                                {/* Header of line item */}
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="inline-flex size-5 sm:size-6 items-center justify-center rounded-full bg-primary/10 text-[10px] sm:text-xs font-bold text-primary">
                                            {index + 1}
                                        </span>
                                        <span className="text-xs font-bold text-foreground">
                                            Line Item #{index + 1}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center gap-1.5 text-right">
                                            {isGst && (
                                                <span className="text-[10px] text-muted-foreground hidden sm:inline">
                                                    (Sub: ₹{subTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })})
                                                </span>
                                            )}
                                            <span className="text-xs sm:text-sm font-black text-primary">
                                                ₹{lineTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>

                                        {fields.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => remove(index)}
                                                title="Remove line item"
                                                className="inline-flex size-7 items-center justify-center rounded-md text-rose-500 hover:bg-rose-500/10 hover:text-rose-600 transition-colors cursor-pointer"
                                            >
                                                <HiOutlineTrash className="size-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Form fields for line item */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-start">
                                    {/* Product / Item Name */}
                                    <div className={isGst ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-2 lg:col-span-6"}>
                                        <label className="text-[11px] font-semibold text-foreground/80 block mb-1">
                                            Product / Item Name <span className="text-rose-500">*</span>
                                        </label>
                                        <Input
                                            {...register(`products.${index}.productName`)}
                                            list={`product-catalog-${index}`}
                                            placeholder="Enter or select product..."
                                            className={`h-9 text-xs font-medium transition-colors ${itemError?.productName ? "border-rose-500 focus-visible:border-rose-500" : ""}`}
                                        />
                                        <datalist id={`product-catalog-${index}`}>
                                            {productsCatalog.map((p) => (
                                                <option key={p._id || p.id} value={p.name} />
                                            ))}
                                        </datalist>
                                        {itemError?.productName && (
                                            <p className="text-[10px] text-rose-500 font-medium mt-1">
                                                {itemError.productName.message}
                                            </p>
                                        )}
                                    </div>

                                    {/* Quantity / Amount */}
                                    <div className={isGst ? "col-span-1 lg:col-span-2" : "col-span-1 lg:col-span-3"}>
                                        <label className="text-[11px] font-semibold text-foreground/80 block mb-1">
                                            Qty / Amount <span className="text-rose-500">*</span>
                                        </label>
                                        <Input
                                            type="text"
                                            {...register(`products.${index}.amount`, { valueAsNumber: true })}
                                            placeholder="Qty"
                                            className={`h-9 text-xs font-semibold transition-colors ${itemError?.amount ? "border-rose-500 focus-visible:border-rose-500" : ""}`}
                                        />
                                        {itemError?.amount && (
                                            <p className="text-[10px] text-rose-500 font-medium mt-1">
                                                {itemError.amount.message}
                                            </p>
                                        )}
                                    </div>

                                    {/* Rate */}
                                    <div className={isGst ? "col-span-1 lg:col-span-2" : "col-span-1 lg:col-span-3"}>
                                        <label className="text-[11px] font-semibold text-foreground/80 block mb-1">
                                            Rate (₹) <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                                                ₹
                                            </span>
                                            <Input
                                                type="text"
                                                {...register(`products.${index}.rate`, { valueAsNumber: true })}
                                                placeholder="0.00"
                                                className={`h-9 pl-6 text-xs font-semibold transition-colors ${itemError?.rate ? "border-rose-500 focus-visible:border-rose-500" : ""}`}
                                            />
                                        </div>
                                        {itemError?.rate && (
                                            <p className="text-[10px] text-rose-500 font-medium mt-1">
                                                {itemError.rate.message}
                                            </p>
                                        )}
                                    </div>

                                    {/* CGST (%) & SGST (%) if GST */}
                                    {isGst && (
                                        <>
                                            <div className="col-span-1 lg:col-span-2">
                                                <label className="text-[11px] font-semibold text-foreground/80 block mb-1">
                                                    CGST (%)
                                                </label>
                                                <Input
                                                    type="text"
                                                    {...register(`products.${index}.cgst`, { valueAsNumber: true })}
                                                    placeholder="0"
                                                    className={`h-9 text-xs font-semibold transition-colors ${itemError?.cgst ? "border-rose-500" : ""}`}
                                                />
                                            </div>

                                            <div className="col-span-1 lg:col-span-2">
                                                <label className="text-[11px] font-semibold text-foreground/80 block mb-1">
                                                    SGST (%)
                                                </label>
                                                <Input
                                                    type="text"
                                                    {...register(`products.${index}.sgst`, { valueAsNumber: true })}
                                                    placeholder="0"
                                                    className={`h-9 text-xs font-semibold transition-colors ${itemError?.sgst ? "border-rose-500" : ""}`}
                                                />
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Add Product Button */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
                    <p className="text-[11px] text-muted-foreground text-center sm:text-left">
                        {fields.length} {fields.length === 1 ? "product" : "products"} added
                    </p>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                            append({
                                ...DEFAULT_LINE_ITEM,
                            })
                        }
                        className="h-9 text-xs gap-1.5 border-dashed font-semibold cursor-pointer hover:bg-primary/5 hover:border-primary/40 w-full sm:w-auto justify-center"
                    >
                        <HiOutlinePlus className="size-3.5 text-primary" />
                        <span>Add Product</span>
                    </Button>
                </div>
            </div>

            {/* SECTION 3: PAYMENT, SETTLEMENT & SUMMARY */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                {/* Left Column: Payment & Terms */}
                <div className="p-3.5 sm:p-5 rounded-2xl border border-border/80 bg-card space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <HiOutlineCreditCard className="size-4 text-primary" />
                        <span>3. Payment & Settlement Terms</span>
                    </h3>

                    <div className="space-y-4">
                        {/* Discount */}
                        <div>
                            <label className="text-xs font-bold text-foreground block mb-1.5">
                                Discount on Bill (₹)
                            </label>
                            <Input
                                type="text"
                                {...register("discount", { valueAsNumber: true })}
                                placeholder="0.00"
                                className="h-9 text-xs font-semibold"
                            />
                            {errors.discount && (
                                <p className="text-[11px] text-rose-500 font-medium mt-1">
                                    {errors.discount.message}
                                </p>
                            )}
                        </div>

                        {/* Paid Status Toggle */}
                        <div className="p-3 sm:p-3.5 rounded-xl border border-border/80 bg-muted/30 space-y-3">
                            <label className="text-xs font-bold text-foreground block">
                                Payment Settlement Status
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setValue("isPaid", false, { shouldValidate: true })}
                                    className={`py-2 px-2 sm:px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer text-center truncate ${!watchedIsPaid
                                        ? "bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-400 shadow-2xs"
                                        : "border-border/80 text-muted-foreground hover:bg-muted"
                                        }`}
                                >
                                    Unpaid / Credit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setValue("isPaid", true, { shouldValidate: true });
                                        if (!watchedTransactionMode) {
                                            setValue("transactionMode", "Cash", { shouldValidate: true });
                                        }
                                    }}
                                    className={`py-2 px-2 sm:px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer text-center truncate ${watchedIsPaid
                                        ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 shadow-2xs"
                                        : "border-border/80 text-muted-foreground hover:bg-muted"
                                        }`}
                                >
                                    Paid Immediately
                                </button>
                            </div>
                        </div>

                        {/* Transaction Mode (When Paid) */}
                        {watchedIsPaid && (
                            <div>
                                <label className="text-xs font-bold text-foreground block mb-1.5">
                                    Transaction Mode <span className="text-rose-500">*</span>
                                </label>
                                <Controller
                                    control={control}
                                    name="transactionMode"
                                    render={({ field }) => (
                                        <Select
                                            value={field.value || "Cash"}
                                            onValueChange={field.onChange}
                                        >
                                            <SelectTrigger className="h-9 text-xs font-semibold">
                                                <SelectValue placeholder="Select Payment Mode" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {PAYMENT_MODES.map((mode) => (
                                                    <SelectItem key={mode} value={mode} className="text-xs py-1.5 cursor-pointer">
                                                        {mode}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                />
                                {errors.transactionMode && (
                                    <p className="text-[11px] text-rose-500 font-medium mt-1">
                                        {errors.transactionMode.message}
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Remark */}
                        <div>
                            <label className="text-xs font-bold text-foreground block mb-1.5">
                                Remark / Notes (Optional)
                            </label>
                            <Input
                                {...register("remark")}
                                placeholder="e.g. Delivery batch #, payment note, invoice reference..."
                                className="h-9 text-xs"
                                maxLength={250}
                            />
                        </div>
                    </div>
                </div>

                {/* Right Column: Bill Total & Real-Time Settlement Simulation */}
                <div className="p-3.5 sm:p-5 rounded-2xl border border-border/80 bg-card space-y-4 flex flex-col justify-between">
                    <div className="space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <HiOutlineDocumentText className="size-4 text-primary" />
                            <span>Bill Summary & Financial Deltas</span>
                        </h3>

                        {/* Cost Breakdown */}
                        <div className="space-y-2 p-3 sm:p-3.5 bg-muted/30 rounded-xl border border-border/60 text-xs">
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Item Subtotal:</span>
                                <span className="font-semibold text-foreground">
                                    ₹{subTotalSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>

                            {isGst && (
                                <>
                                    <div className="flex justify-between items-center text-muted-foreground">
                                        <span>CGST Total:</span>
                                        <span className="font-semibold text-purple-600 dark:text-purple-400">
                                            +₹{totalCgstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center text-muted-foreground">
                                        <span>SGST Total:</span>
                                        <span className="font-semibold text-purple-600 dark:text-purple-400">
                                            +₹{totalSgstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                </>
                            )}

                            {Number(watchedDiscount) > 0 && (
                                <div className="flex justify-between items-center text-emerald-600 font-semibold">
                                    <span>Discount:</span>
                                    <span>
                                        -₹{Number(watchedDiscount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                            )}

                            <div className="pt-2 border-t border-border flex justify-between items-center text-sm font-black text-foreground">
                                <span>Grand Total Amount:</span>
                                <span className="text-base sm:text-lg text-primary">
                                    ₹{grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>

                        {/* Real-time Ledger Simulation Preview */}
                        {settlementPreview && (
                            <div className="p-3 sm:p-3.5 bg-muted/20 rounded-xl border border-border/60 text-xs space-y-2">
                                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                                    Supplier Ledger Balance Impact
                                </span>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                                    <div className="p-2 sm:p-2.5 rounded-lg bg-card border border-border/60">
                                        <span className="text-muted-foreground block text-[10px]">Current Payable</span>
                                        <span className="font-bold text-rose-600">
                                            ₹{settlementPreview.initialPay.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>

                                    <div className="p-2 sm:p-2.5 rounded-lg bg-card border border-border/60">
                                        <span className="text-muted-foreground block text-[10px]">New Payable After Bill</span>
                                        <span className="font-bold text-rose-600">
                                            ₹{settlementPreview.finalCustPay.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                </div>

                                {settlementPreview.offsetAmount > 0 && (
                                    <p className="text-[11px] text-emerald-600 font-medium">
                                        • Prior supplier advance of ₹{settlementPreview.offsetAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })} automatically offsets this purchase.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Bottom Action Buttons */}
                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleReset}
                            disabled={isSubmitting}
                            className="h-9 px-4 text-xs font-semibold cursor-pointer w-full sm:w-auto justify-center"
                        >
                            Reset
                        </Button>

                        <Button
                            type="submit"
                            disabled={isSubmitting}
                            className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                        >
                            {isSubmitting ? (
                                <div className="flex items-center gap-2">
                                    <CgSpinner className="size-4 animate-spin" />
                                    <span>Saving Bill...</span>
                                </div>
                            ) : (
                                <span>{isEditMode ? "Update Purchase Bill" : "Confirm & Save Purchase Bill"}</span>
                            )}
                        </Button>
                    </div>
                </div>
            </div>
        </form>
    );
};

// =========================================================================
// MAIN EXPORT COMPONENT
// =========================================================================
export const Purchase = ({ defaultTab = "bills" }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { editingPurchase, setEditingPurchase } = usePurchase();

    // Determine current route-based tab
    const isAddPath = location.pathname.endsWith("/add-bill") || defaultTab === "add";
    const [activeTab, setActiveTab] = useState(isAddPath ? "form" : "bills");
    const [viewingBill, setViewingBill] = useState(null);

    const isEditMode = Boolean(editingPurchase && (editingPurchase._id || editingPurchase.id));

    // Synchronize tab whenever the route path or defaultTab changes
    useEffect(() => {
        if (location.pathname.endsWith("/add-bill") || defaultTab === "add") {
            setActiveTab("form");
        } else if (location.pathname.endsWith("/bills") || defaultTab === "bills") {
            setActiveTab("bills");
            setEditingPurchase(null);
        }
    }, [location.pathname, defaultTab, setEditingPurchase]);

    // Handle Add New
    const handleAddNew = useCallback(() => {
        setEditingPurchase(null);
        setActiveTab("form");
        navigate("/purchases/add-bill");
    }, [setEditingPurchase, navigate]);

    // Handle Edit from AgGrid
    const handleEditFromGrid = useCallback((bill) => {
        setEditingPurchase(bill);
        setActiveTab("form");
        navigate("/purchases/add-bill");
    }, [setEditingPurchase, navigate]);

    // Handle Form Back / Cancel / Success
    const handleFormBack = useCallback(() => {
        setEditingPurchase(null);
        setActiveTab("bills");
        navigate("/purchases/bills");
    }, [setEditingPurchase, navigate]);

    return (
        <div className="w-full space-y-4">
            {/* Header & Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-lg sm:text-xl font-bold text-foreground">
                        Purchase Bills & Procurement
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Manage supplier invoices, purchase orders, GST tax line items, and accounts payable.
                    </p>
                </div>

                {/* Tabs Toggle */}
                <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border/60 w-full sm:w-auto">
                    <button
                        type="button"
                        onClick={() => {
                            if (isEditMode) setEditingPurchase(null);
                            setActiveTab("bills");
                            navigate("/purchases/bills");
                        }}
                        className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeTab === "bills"
                            ? "bg-background text-foreground shadow-2xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineReceiptPercent className="size-4 text-primary" />
                        <span>Bills Directory</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setEditingPurchase(null);
                            setActiveTab("form");
                            navigate("/purchases/add-bill");
                        }}
                        className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none ${activeTab === "form"
                            ? "bg-background text-foreground shadow-2xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        {isEditMode ? (
                            <>
                                <HiOutlinePencilSquare className="size-4 text-amber-500" />
                                <span>Edit Bill</span>
                                <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                            </>
                        ) : (
                            <>
                                <HiOutlinePlus className="size-4 text-primary" />
                                <span>Add Bill</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Main Content */}
            {activeTab === "bills" ? (
                <BillsList
                    onAddNew={handleAddNew}
                    onEditBill={handleEditFromGrid}
                    onViewBill={(bill) => setViewingBill(bill)}
                />
            ) : (
                <AddBillForm
                    key={editingPurchase?._id || editingPurchase?.id || "create"}
                    onCancel={handleFormBack}
                    onSuccess={handleFormBack}
                />
            )}

            {/* View & Print Invoice Modal */}
            <Dialog open={Boolean(viewingBill)} onOpenChange={(open) => !open && setViewingBill(null)}>
                <DialogContent
                    className="!max-w-[95vw] md:!max-w-[940px] w-full p-0 border-0 bg-transparent shadow-none px-2 sm:px-0 max-h-[95vh] overflow-y-auto"
                >
                    {viewingBill && (
                        <PurchaseInvoice purchase={viewingBill} onClose={() => setViewingBill(null)} />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default Purchase;
