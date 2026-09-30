import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
    HiOutlineArrowsRightLeft,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineCheck,
    HiOutlineArrowLeft,
    HiOutlineArrowDownCircle,
    HiOutlineArrowUpCircle,
    HiOutlineCurrencyRupee,
    HiOutlineUser,
    HiOutlineBuildingOffice2,
    HiOutlineShieldExclamation,
    HiOutlineDocumentText,
    HiOutlineScale,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import FilterBar, { FilterSelect } from "@/components/page/FilterBar";
import { TRANSACTION_TYPE_OPTIONS, PAYMENT_MODE_OPTIONS, optionLabel } from "@/config/filters";
import { Button } from "@/components/ui/button";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import { formatINR } from "@/utils/format";
import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import { FormHeader, FormSection, FormActions } from "@/components/form/FormLayout";
import { FormLabel, FieldError, FieldHint } from "@/components/form/Field";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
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

import { useAccount } from "../accountContext";
import { useCustomer } from "@/features/customer/customerContext";
import { useAuth } from "@/features/auth/authContext";
import { exportToExcel, describeDateRange } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { lockMessage } from "@/utils/partyLedger";
import { getLast30DaysRange, formatDateToISO } from "@/utils/dateUtils";
import { PAYMENT_MODES, TRANSACTION_TYPES } from "@/validations/constants";

// Credit / Debit toggle in the entry form; `active` is the selected-state colouring
const TYPE_CHOICES = [
    {
        value: "Credit",
        label: "Credit (Money IN)",
        icon: HiOutlineArrowDownCircle,
        active: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    },
    {
        value: "Debit",
        label: "Debit (Money OUT)",
        icon: HiOutlineArrowUpCircle,
        active: "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-400",
    },
];

const emptyForm = (today) => ({
    date: today,
    custId: "",
    transactionType: "Credit",
    transactionMode: "Cash",
    totalAmount: "",
    remark: "",
});

// Form values for an existing transaction (edit mode)
const transactionToForm = (tx, today) => ({
    date: tx.date ? formatDateToISO(new Date(tx.date)) : today,
    custId: tx.custId?._id || tx.custId || "",
    transactionType: tx.transactionType || "Credit",
    transactionMode: tx.transactionMode || tx.paymentMode || "Cash",
    totalAmount: String(tx.totalAmount || ""),
    remark: tx.remark || "",
});

export const Transaction = ({ defaultTab = "details" }) => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user } = useAuth();

    const {
        transactions,
        isTransactionsLoading,
        fetchTransactions,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        editingTransaction,
        setEditingTransaction,
        fetchAccount,
    } = useAccount();

    const { customers, isLoading: isCustomersLoading, getCustomerList } = useCustomer();

    const todayStr = useMemo(() => formatDateToISO(new Date()), []);
    const defaultRange = useMemo(() => getLast30DaysRange(), []);

    // Tab state: "details" | "add"
    const [activeTab, setActiveTab] = useState(defaultTab);
    const [dateRange, setDateRange] = useState({
        startDate: defaultRange.startDate,
        endDate: defaultRange.endDate,
        label: "Last 30 Days",
    });

    // Table Filter states
    const [typeFilter, setTypeFilter] = useState("ALL"); // "ALL" | "Credit" | "Debit"
    const [modeFilter, setModeFilter] = useState("ALL"); // "ALL" | "Cash" | "Online" | "Cheque"
    const gridRef = useRef(null);

    const [isExporting, setIsExporting] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [deletingTx, setDeletingTx] = useState(null);

    // Form State
    const [formData, setFormData] = useState(() => emptyForm(todayStr));
    const [formErrors, setFormErrors] = useState({});

    // Parse URL search params if navigated from Collect/Pay buttons
    useEffect(() => {
        const tabParam = searchParams.get("tab");
        const typeParam = searchParams.get("type");
        const custIdParam = searchParams.get("custId");

        if (tabParam === "add") {
            setActiveTab("add");
        }
        if (typeParam && (typeParam === "Credit" || typeParam === "Debit")) {
            setFormData((prev) => ({ ...prev, transactionType: typeParam }));
        }
        if (custIdParam) {
            setFormData((prev) => ({ ...prev, custId: custIdParam }));
        }
    }, [searchParams]);

    // Handle when editingTransaction changes
    useEffect(() => {
        if (editingTransaction) {
            setActiveTab("add");
            setFormData(transactionToForm(editingTransaction, todayStr));
            setFormErrors({});
        }
    }, [editingTransaction, todayStr]);

    // Customers list for SearchableSelect options
    const customerOptions = useMemo(() => {
        return customers.map((c) => {
            const isFarmer = c.customerType === "Farmer";
            const name = isFarmer ? c.farmerName : c.companyName;
            const rec = Number(c.receivableAmount || 0);
            const pay = Number(c.payableAmount || 0);

            let dueText = "Clear (₹0)";
            if (rec > 0) dueText = `Receivable: ₹${rec.toLocaleString("en-IN")}`;
            if (pay > 0) dueText = `Payable: ₹${pay.toLocaleString("en-IN")}`;

            return {
                value: c._id || c.id,
                label: name,
                subLabel: [c.customerCode, c.contact, dueText].filter(Boolean).join(" • "),
                badge: c.customerType,
                raw: c,
            };
        });
    }, [customers]);

    // Selected customer object for live settlement simulation
    const selectedCustomer = useMemo(() => {
        if (!formData.custId) return null;
        return customers.find((c) => (c._id || c.id) === formData.custId) || null;
    }, [customers, formData.custId]);

    // Live settlement preview calculation
    const settlementPreview = useMemo(() => {
        if (!selectedCustomer) return null;

        const amount = Number(formData.totalAmount || 0);
        const initialRec = Number(selectedCustomer.receivableAmount || 0);
        const initialPay = Number(selectedCustomer.payableAmount || 0);

        let finalCustRec = initialRec;
        let finalCustPay = initialPay;
        let explanation = "";

        if (formData.transactionType === "Debit") {
            // DEBIT = Money paid to customer
            if (initialPay > 0) {
                const offset = Math.min(initialPay, amount);
                finalCustPay = Number((initialPay - offset).toFixed(2));
                const excess = Number((amount - offset).toFixed(2));
                if (excess > 0) {
                    finalCustRec = Number((initialRec + excess).toFixed(2));
                    explanation = `Settles ₹${offset.toFixed(2)} of company payable, and remaining ₹${excess.toFixed(2)} creates a receivable from customer.`;
                } else {
                    explanation = `Reduces payable from ₹${initialPay.toFixed(2)} to ₹${finalCustPay.toFixed(2)}.`;
                }
            } else {
                finalCustRec = Number((initialRec + amount).toFixed(2));
                explanation = `Customer now owes you ₹${amount.toFixed(2)} more (Receivable).`;
            }
        } else {
            // CREDIT = Money received from customer
            if (initialRec > 0) {
                const offset = Math.min(initialRec, amount);
                finalCustRec = Number((initialRec - offset).toFixed(2));
                const excess = Number((amount - offset).toFixed(2));
                if (excess > 0) {
                    finalCustPay = Number((initialPay + excess).toFixed(2));
                    explanation = `Settles ₹${offset.toFixed(2)} of customer debt, and excess ₹${excess.toFixed(2)} becomes company payable to customer.`;
                } else {
                    explanation = `Reduces customer receivable debt from ₹${initialRec.toFixed(2)} to ₹${finalCustRec.toFixed(2)}.`;
                }
            } else {
                finalCustPay = Number((initialPay + amount).toFixed(2));
                explanation = `Customer advance/excess payment of ₹${amount.toFixed(2)} added as company Payable.`;
            }
        }

        return {
            initialRec,
            initialPay,
            finalCustRec,
            finalCustPay,
            explanation,
        };
    }, [selectedCustomer, formData.transactionType, formData.totalAmount]);

    // Period KPI metrics
    const periodStats = useMemo(() => {
        let totalCredit = 0;
        let totalDebit = 0;

        transactions.forEach((tx) => {
            const amount = Number(tx.totalAmount || 0);
            if (tx.transactionType === "Credit") totalCredit += amount;
            if (tx.transactionType === "Debit") totalDebit += amount;
        });

        return {
            totalCredit,
            totalDebit,
            netFlow: totalCredit - totalDebit,
            count: transactions.length,
        };
    }, [transactions]);

    // Filter transactions for AG Grid Table
    const filteredTransactions = useMemo(() => {
        return transactions.filter((tx) => {
            if (typeFilter !== "ALL" && tx.transactionType !== typeFilter) return false;
            const mode = tx.transactionMode || tx.paymentMode || "Cash";
            if (modeFilter !== "ALL" && mode !== modeFilter) return false;
            return true;
        });
    }, [transactions, typeFilter, modeFilter]);

    // Refresh transaction list
    const handleRefresh = useCallback(async () => {
        try {
            await Promise.all([
                fetchTransactions(dateRange.startDate, dateRange.endDate),
                fetchAccount(),
                getCustomerList(),
            ]);
            toast.success("Transactions refreshed");
        } catch (err) {
            toast.error("Failed to refresh transactions", { description: err?.message });
        }
    }, [fetchTransactions, fetchAccount, getCustomerList, dateRange]);

    // Date range filter change
    const handleDateRangeChange = useCallback(
        (range) => {
            setDateRange(range);
            if (range.startDate && range.endDate) {
                fetchTransactions(range.startDate, range.endDate);
            }
        },
        [fetchTransactions]
    );

    // Cancel edit
    const handleCancelEdit = () => {
        setEditingTransaction(null);
        setFormData(emptyForm(todayStr));
        setFormErrors({});
        setActiveTab("details");
        // Clear url params
        setSearchParams({});
    };

    // Reset: editing goes back to the saved values, a new entry is cleared (stays on the form)
    const handleResetForm = () => {
        setFormData(editingTransaction ? transactionToForm(editingTransaction, todayStr) : emptyForm(todayStr));
        setFormErrors({});
    };

    // Set one field and clear its validation message
    const updateField = (name, value) => {
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (formErrors[name]) setFormErrors((prev) => ({ ...prev, [name]: undefined }));
    };

    // Form input validation
    const validateForm = () => {
        const errors = {};
        if (!formData.date) errors.date = "Transaction date is required.";
        if (!formData.custId) errors.custId = "Please select a customer or party.";
        if (!formData.totalAmount || Number(formData.totalAmount) <= 0) {
            errors.totalAmount = "Please enter a valid amount greater than 0.";
        }
        if (!formData.transactionType) errors.transactionType = "Transaction type is required.";
        if (!formData.transactionMode) errors.transactionMode = "Payment mode is required.";
        if (formData.remark && formData.remark.length > 250) {
            errors.remark = "Remark cannot exceed 250 characters.";
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    // Handle Form Submit (Add / Edit)
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm()) {
            toast.error("Please fill all required fields correctly");
            return;
        }

        setIsSubmitting(true);
        try {
            const payload = {
                date: formData.date,
                custId: formData.custId,
                totalAmount: Number(formData.totalAmount),
                transactionType: formData.transactionType,
                transactionMode: formData.transactionMode,
                paymentMode: formData.transactionMode,
                remark: formData.remark.trim(),
            };

            if (editingTransaction) {
                const id = editingTransaction._id || editingTransaction.id;
                await updateTransaction(id, payload);
                toast.success("Transaction updated");
            } else {
                await addTransaction(payload);
                toast.success("Transaction recorded");
            }

            // Reset form and switch to table
            handleCancelEdit();
            // Also refresh customer list to get updated dues
            getCustomerList();
        } catch (error) {
            console.error("Transaction submit error:", error);
            const formatted = errorFormatter(error);
            toast.error(editingTransaction ? "Failed to update transaction" : "Failed to add transaction", {
                description: formatted?.message || error?.message,
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    // Handle Start Edit
    const handleStartEdit = (tx) => {
        // Bill cash lines, payroll lines and entries already settled against are locked by the server
        if (tx.lock && tx.lock.reason !== "EXPIRED") {
            toast.error("Transaction is locked", { description: lockMessage(tx.lock, "transaction") });
            return;
        }

        // Check 48h limit
        const creationTime = new Date(tx.createdAt || tx.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
        const isLocked = Date.now() - creationTime > MAX_EDIT_WINDOW_MS;

        if (isLocked) {
            toast.error("Transaction is locked", {
                description: "Transactions older than 48 hours cannot be edited.",
            });
            return;
        }

        const creatorId = tx.createdBy?._id || tx.createdBy;
        const currentUserId = user?._id || user?.id;
        const isAdmin = user?.role === "ADMIN";

        if (creatorId && currentUserId && creatorId.toString() !== currentUserId.toString() && !isAdmin) {
            toast.error("Permission denied", {
                description: "Only the creator of this transaction or an admin can edit it.",
            });
            return;
        }

        setEditingTransaction(tx);
        setActiveTab("add");
    };

    // Handle Start Delete
    const handleStartDelete = (tx) => {
        // Bill cash lines, payroll lines and entries already settled against are locked by the server
        if (tx.lock && tx.lock.reason !== "EXPIRED") {
            toast.error("Transaction is locked", { description: lockMessage(tx.lock, "transaction") });
            return;
        }

        const creationTime = new Date(tx.createdAt || tx.date).getTime();
        const MAX_EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
        const isLocked = Date.now() - creationTime > MAX_EDIT_WINDOW_MS;

        if (isLocked) {
            toast.error("Transaction is locked", {
                description: "Transactions older than 48 hours cannot be deleted.",
            });
            return;
        }

        setDeletingTx(tx);
    };

    // Confirm Delete
    const handleConfirmDelete = async () => {
        if (!deletingTx) return;
        const id = deletingTx._id || deletingTx.id;

        try {
            await deleteTransaction(id);
            toast.success("Transaction deleted and balances reverted");
            setDeletingTx(null);
            getCustomerList();
        } catch (error) {
            toast.error("Failed to delete transaction", {
                description: error?.message,
            });
        }
    };

    // Export Transactions to Excel
    const handleExportExcel = useCallback(async () => {
        // Exactly what the table shows: type/mode filters + table search, column filters and sort
        const visibleTransactions = gridRef.current?.getVisibleRows?.() ?? filteredTransactions;
        if (!visibleTransactions || visibleTransactions.length === 0) {
            toast.error("No transactions to export");
            return;
        }

        setIsExporting(true);
        try {
            const exportData = visibleTransactions.map((tx, idx) => {
                const cust = tx.custId;
                const custName = cust
                    ? cust.customerType === "Farmer"
                        ? cust.farmerName
                        : `${cust.companyName || ""}${cust.ownerName ? ` (${cust.ownerName})` : ""}`
                    : tx.expenseId?.category
                      ? `Expense: ${tx.expenseId.category}${tx.expenseId.paidTo ? ` (${tx.expenseId.paidTo})` : ""}`
                      : tx.cleaningTeamId?.name
                      ? `${tx.cleaningTeamId.name} (Cleaning team)`
                      : tx.empId?.name || "Unknown";
                const amount = Number(tx.totalAmount || 0);

                return {
                    sr: idx + 1,
                    date: tx.date,
                    type: tx.transactionType,
                    customer: custName,
                    customerType: cust?.customerType || "",
                    contact: cust?.contact || "",
                    mode: tx.transactionMode || tx.paymentMode || "",
                    credit: tx.transactionType === "Credit" ? amount : null,
                    debit: tx.transactionType === "Debit" ? amount : null,
                    remark: tx.remark || "",
                    createdBy: tx.createdBy?.name || "",
                };
            });

            await exportToExcel({
                data: exportData,
                columns: [
                    { header: "#", key: "sr", type: "index" },
                    { header: "Date", key: "date", type: "date" },
                    { header: "Type", key: "type", tone: (value) => (value === "Credit" ? "success" : "danger") },
                    { header: "Customer / Party", key: "customer" },
                    { header: "Customer Type", key: "customerType" },
                    { header: "Contact", key: "contact" },
                    { header: "Mode", key: "mode" },
                    { header: "Credit In (₹)", key: "credit", type: "currency", total: true },
                    { header: "Debit Out (₹)", key: "debit", type: "currency", total: true },
                    { header: "Remark", key: "remark", width: 36 },
                    { header: "Recorded By", key: "createdBy" },
                ],
                fileName: `Transactions_${dateRange.startDate}_to_${dateRange.endDate}`,
                sheetName: "Transactions",
                title: "Transaction Ledger",
                filters: [
                    { label: "Period", value: describeDateRange(dateRange.startDate, dateRange.endDate) },
                    { label: "Type", value: optionLabel(TRANSACTION_TYPE_OPTIONS, typeFilter) },
                    { label: "Mode", value: optionLabel(PAYMENT_MODE_OPTIONS, modeFilter) },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });
            toast.success("Transactions exported");
        } catch (err) {
            toast.error("Export failed", { description: err.message });
        } finally {
            setIsExporting(false);
        }
    }, [filteredTransactions, dateRange, typeFilter, modeFilter]);

    // AG Grid Column Definitions
    const columnDefs = useMemo(() => {
        return [
            {
                headerName: "Sr",
                valueGetter: "node.rowIndex + 1",
                width: 55,
                minWidth: 50,
                maxWidth: 65,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "font-mono text-muted-foreground text-center text-xs",
            },
            {
                headerName: "Actions",
                field: "actions",
                width: 100,
                minWidth: 90,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const tx = params.data;
                    if (!tx) return null;

                    const creationTime = new Date(tx.createdAt || tx.date).getTime();
                    const isLocked = Boolean(tx.lock) || Date.now() - creationTime > 2 * 24 * 60 * 60 * 1000;
                    const lockText = lockMessage(tx.lock, "transaction") || "Locked (> 48 hrs)";

                    return (
                        <div className="flex items-center justify-center gap-1 h-full">
                            <button
                                type="button"
                                onClick={() => handleStartEdit(tx)}
                                disabled={isLocked}
                                className={`p-1.5 rounded-md transition-colors cursor-pointer ${isLocked
                                    ? "text-muted-foreground/40 cursor-not-allowed"
                                    : "text-primary hover:bg-primary/10"
                                    }`}
                                title={isLocked ? lockText : "Edit Transaction"}
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>

                            <button
                                type="button"
                                onClick={() => handleStartDelete(tx)}
                                disabled={isLocked}
                                className={`p-1.5 rounded-md transition-colors cursor-pointer ${isLocked
                                    ? "text-muted-foreground/40 cursor-not-allowed"
                                    : "text-rose-600 hover:bg-rose-500/10"
                                    }`}
                                title={isLocked ? lockText : "Delete Transaction"}
                            >
                                <HiOutlineTrash className="w-4 h-4" />
                            </button>
                        </div>
                    );
                },
            },
            {
                headerName: "Date",
                field: "date",
                width: 120,
                minWidth: 110,
                headerClass: "ag-header-center",
                cellClass: "text-center font-medium text-xs text-foreground",
                valueFormatter: (params) => {
                    if (!params.value) return "-";
                    return new Date(params.value).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    });
                },
            },
            {
                headerName: "Type",
                field: "transactionType",
                width: 160,
                minWidth: 110,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isCredit = params.value === "Credit";
                    return (
                        <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 mt-2 rounded-md text-xs font-medium select-none ${isCredit
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                                : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25"
                                }`}
                        >
                            {isCredit ? (
                                <HiOutlineArrowDownCircle className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                                <HiOutlineArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{isCredit ? "Credit (IN)" : "Debit (OUT)"}</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Customer / Party",
                field: "custId",
                minWidth: 220,
                flex: 1.5,
                cellRenderer: (params) => {
                    const cust = params.data?.custId;
                    if (!cust) {
                        // Payroll and cleaning-team cash lines have no customer
                        const team = params.data?.cleaningTeamId;
                        const emp = params.data?.empId;
                        const expense = params.data?.expenseId;
                        if (!team && !emp && !expense) return <span className="text-muted-foreground text-xs italic">Unknown</span>;
                        return (
                            <div className="flex justify-start items-center h-full gap-2">
                                <div className="size-7 rounded-lg flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                                    <HiOutlineUser className="size-3.5" />
                                </div>
                                <div className="min-w-0 flex flex-col justify-center h-full mt-2">
                                    <div className="font-semibold text-foreground text-xs truncate -mb-2.5">{team ? team.name : expense ? expense.category : emp.name}</div>
                                    <div className="text-[11px] text-muted-foreground truncate">{team ? "Cleaning team" : expense ? ["Expense", expense.expenseNo, expense.paidTo].filter(Boolean).join(" • ") : "Employee salary"}</div>
                                </div>
                            </div>
                        );
                    }

                    const isFarmer = cust.customerType === "Farmer";
                    const mainName = isFarmer
                        ? cust.farmerName
                        : cust.companyName || cust.ownerName || "Party";
                    const subInfo = isFarmer
                        ? cust.contact || "Farmer"
                        : `${cust.ownerName ? `Owner: ${cust.ownerName} • ` : ""}${cust.contact || ""}`;

                    return (
                        <div className="flex justify-start items-center h-full gap-2">
                            <div
                                className={`size-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${isFarmer
                                    ? "text-emerald-600 dark:text-emerald-400 "
                                    : "text-blue-600 dark:text-blue-400"
                                    }`}
                            >
                                {isFarmer ? <HiOutlineUser className="size-3.5" /> : <HiOutlineBuildingOffice2 className="size-3.5" />}
                            </div>
                            <div className="min-w-0 flex flex-col justify-center h-full mt-2">
                                <div className="font-semibold text-foreground text-xs truncate -mb-2.5">{mainName}</div>
                                <div className="text-[11px] text-muted-foreground truncate">{subInfo}</div>
                            </div>
                        </div>
                    );
                },
            },
            {
                headerName: "Mode",
                field: "transactionMode",
                width: 110,
                minWidth: 95,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const mode = params.value || params.data?.paymentMode || "Cash";
                    return (
                        <span className="inline-block mt-2 px-2 py-0.5 rounded-md text-xs font-medium bg-muted text-muted-foreground border border-border/80">
                            {mode}
                        </span>
                    );
                },
            },
            {
                headerName: "Amount (₹)",
                field: "totalAmount",
                width: 150,
                minWidth: 130,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isCredit = params.data?.transactionType === "Credit";
                    const amt = Number(params.value || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                    });
                    return (
                        <span
                            className={`text-xs font-bold tracking-tight ${isCredit
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                                }`}
                        >
                            {isCredit ? "+ " : "- "}{amt}
                        </span>
                    );
                },
            },
            {
                headerName: "Remark",
                field: "remark",
                minWidth: 160,
                flex: 1,
                cellClass: "text-xs text-muted-foreground truncate",
                valueFormatter: (params) => params.value || "-",
            },
            {
                headerName: "Recorded By",
                field: "createdBy",
                width: 140,
                minWidth: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs text-muted-foreground",
                valueFormatter: (params) => params.value?.name || "-",
            },
        ];
    }, []);

    const isLoading = isTransactionsLoading || isCustomersLoading;

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Transactions"
                description="Record credit & debit entries, track banking and cash movements, and manage ledger settlements."
                actions={
                    <Button type="button" variant="outline" onClick={handleRefresh} disabled={isLoading} className="cursor-pointer">
                        <HiOutlineArrowPath className={isLoading ? "animate-spin" : ""} />
                        <span>Refresh</span>
                    </Button>
                }
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={(tab) => {
                            if (tab === "details" && editingTransaction) handleCancelEdit();
                            setActiveTab(tab);
                        }}
                        items={[
                            { value: "details", label: "Transaction Logs", count: transactions.length },
                            editingTransaction
                                ? { value: "add", label: "Edit Transaction", status: "Editing" }
                                : { value: "add", label: "Add Transaction Entry" },
                        ]}
                    />
                }
            />

            <StatGrid>
                <StatCard
                    label="Total Entries"
                    value={periodStats.count}
                    caption="In the selected period"
                    icon={HiOutlineDocumentText}
                    tone="neutral"
                />
                <StatCard
                    label="Total Credits (In)"
                    value={`+${formatINR(periodStats.totalCredit)}`}
                    caption="Money received"
                    icon={HiOutlineArrowDownCircle}
                    tone="success"
                    highlight
                />
                <StatCard
                    label="Total Debits (Out)"
                    value={`-${formatINR(periodStats.totalDebit)}`}
                    caption="Money paid out"
                    icon={HiOutlineArrowUpCircle}
                    tone="danger"
                    highlight
                />
                <StatCard
                    label="Net Cash Movement"
                    value={`${periodStats.netFlow >= 0 ? "+" : "-"}${formatINR(Math.abs(periodStats.netFlow))}`}
                    caption="Inflow minus outflow"
                    icon={HiOutlineScale}
                    tone={periodStats.netFlow >= 0 ? "success" : "danger"}
                    highlight
                />
            </StatGrid>

            {/* TAB 1: TRANSACTION DETAILS & TABLE */}
            {activeTab === "details" && (
                <div className="space-y-3">
                    <FilterBar>
                        <DateFilter className="contents" value={dateRange} onChange={handleDateRangeChange} />
                        <FilterSelect label="Transaction type" value={typeFilter} onChange={setTypeFilter} options={TRANSACTION_TYPE_OPTIONS} />
                        <FilterSelect label="Payment mode" value={modeFilter} onChange={setModeFilter} options={PAYMENT_MODE_OPTIONS} />
                    </FilterBar>

                    {/* AG Grid Table */}
                    <AgGridTable
                        ref={gridRef}
                        rowData={filteredTransactions}
                        columnDefs={columnDefs}
                        isLoading={isLoading}
                        enableSearch={true}
                        searchPlaceholder="Search transactions by customer, remark, mode, amount..."
                        enableExport={false}
                        pagination={true}
                        pageSize={15}
                        pageSizeOptions={[10, 15, 25, 50, 100]}
                        height="calc(100vh - 380px)"
                        noRowsMessage="No transactions found for the selected date range and filters."
                        toolbarActions={
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleExportExcel}
                                    disabled={isExporting || filteredTransactions.length === 0}
                                    className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer rounded-lg border-border/80 shadow-xs"
                                    title="Export to Excel"
                                >
                                    {isExporting ? (
                                        <CgSpinner className="w-4 h-4 animate-spin text-primary" />
                                    ) : (
                                        <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
                                    )}
                                    <span>Export Excel</span>
                                </Button>
                            </div>
                        }
                    />
                </div>
            )}

            {/* TAB 2: ADD / EDIT TRANSACTION ENTRY FORM */}
            {activeTab === "add" && (
                <form onSubmit={handleSubmit} className="space-y-4 pb-8" noValidate>
                    <FormHeader
                        title={editingTransaction ? "Edit Transaction Entry" : "Record New Transaction"}
                        description={
                            editingTransaction
                                ? "Modify entry details within the 48-hour adjustment window."
                                : "Add credit or debit entry with automatic double-entry ledger settlement."
                        }
                        actions={
                            <Button type="button" variant="outline" size="sm" onClick={handleCancelEdit} className="cursor-pointer">
                                <HiOutlineArrowLeft className="size-3.5" />
                                <span>Cancel & Back</span>
                            </Button>
                        }
                    />

                    <FormSection title="Party & Date">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {/* Transaction Date */}
                            <div>
                                <FormLabel htmlFor="txDate" required>
                                    Transaction Date
                                </FormLabel>
                                <Input
                                    id="txDate"
                                    type="date"
                                    value={formData.date}
                                    max={todayStr}
                                    onChange={(e) => updateField("date", e.target.value)}
                                    aria-invalid={Boolean(formErrors.date)}
                                />
                                <FieldError>{formErrors.date}</FieldError>
                            </div>

                            {/* Customer / Party */}
                            <div>
                                <FormLabel required>Customer / Party / Farmer</FormLabel>
                                <SearchableSelect
                                    options={customerOptions}
                                    value={formData.custId}
                                    onChange={(val) => updateField("custId", val)}
                                    placeholder="Search and select customer or party..."
                                    searchPlaceholder="Type farmer or party name, phone..."
                                    emptyText="No customer matching search."
                                    className={formErrors.custId ? "border-destructive" : ""}
                                />
                                <FieldError>{formErrors.custId}</FieldError>
                            </div>
                        </div>
                    </FormSection>

                    <FormSection title="Payment Details">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {/* Transaction Type (Credit vs Debit) */}
                            <div>
                                <FormLabel required>Transaction Type</FormLabel>
                                <div role="group" aria-label="Transaction type" className="grid grid-cols-2 gap-2">
                                    {TYPE_CHOICES.map(({ value, label, icon: Icon, active }) => {
                                        const selected = formData.transactionType === value;
                                        return (
                                            <button
                                                key={value}
                                                type="button"
                                                aria-pressed={selected}
                                                onClick={() => updateField("transactionType", value)}
                                                className={cn(
                                                    "flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-[13px] font-medium shadow-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                                                    selected
                                                        ? active
                                                        : "border-input bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground dark:bg-input/30",
                                                )}
                                            >
                                                <Icon className="size-4" />
                                                <span>{label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <FieldHint>
                                    {formData.transactionType === "Credit"
                                        ? "Customer pays company. Increases company balance, settles customer receivables."
                                        : "Company pays customer. Decreases company balance, settles company payables."}
                                </FieldHint>
                            </div>

                            {/* Payment Mode */}
                            <div>
                                <FormLabel required>Payment Mode</FormLabel>
                                <Select value={formData.transactionMode} onValueChange={(val) => updateField("transactionMode", val)}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Select payment mode" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {PAYMENT_MODES.map((mode) => (
                                            <SelectItem key={mode} value={mode}>
                                                {mode}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Amount */}
                            <div>
                                <FormLabel htmlFor="txAmount" required>
                                    Total Amount (₹)
                                </FormLabel>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                                        ₹
                                    </span>
                                    <Input
                                        id="txAmount"
                                        type="text"
                                        inputMode="decimal"
                                        value={formData.totalAmount}
                                        placeholder="0.00"
                                        onChange={(e) => updateField("totalAmount", e.target.value)}
                                        aria-invalid={Boolean(formErrors.totalAmount)}
                                        className="pl-7"
                                    />
                                </div>
                                <FieldError>{formErrors.totalAmount}</FieldError>
                            </div>

                            {/* Remark */}
                            <div>
                                <FormLabel htmlFor="txRemark">
                                    Remark / Notes
                                    <span className="font-normal text-muted-foreground">(optional)</span>
                                </FormLabel>
                                <Input
                                    id="txRemark"
                                    type="text"
                                    maxLength={250}
                                    value={formData.remark}
                                    placeholder="e.g. Bill clearance, advance payment, cheque #4021..."
                                    onChange={(e) => updateField("remark", e.target.value)}
                                />
                            </div>
                        </div>
                    </FormSection>

                    {/* Live settlement preview for the selected party */}
                    {selectedCustomer && settlementPreview && (
                        <FormSection
                            title="Settlement Preview"
                            icon={HiOutlineScale}
                            description={`How this entry changes the balances of ${selectedCustomer.customerType === "Farmer" ? selectedCustomer.farmerName : selectedCustomer.companyName}.`}
                        >
                            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                                {[
                                    { label: "Current Receivable", value: settlementPreview.initialRec, tone: "text-amber-600 dark:text-amber-400" },
                                    { label: "Receivable After", value: settlementPreview.finalCustRec, tone: "text-amber-600 dark:text-amber-400" },
                                    { label: "Current Payable", value: settlementPreview.initialPay, tone: "text-rose-600 dark:text-rose-400" },
                                    { label: "Payable After", value: settlementPreview.finalCustPay, tone: "text-rose-600 dark:text-rose-400" },
                                ].map((item) => (
                                    <div key={item.label} className="rounded-lg border border-border bg-muted/40 p-3">
                                        <p className="truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                            {item.label}
                                        </p>
                                        <p className={cn("mt-1 text-sm font-bold tabular-nums", item.tone)}>{formatINR(item.value)}</p>
                                    </div>
                                ))}
                            </div>
                            <FieldHint className="mt-0">{settlementPreview.explanation}</FieldHint>
                        </FormSection>
                    )}

                    <FormActions className="rounded-xl border border-border bg-card px-5 py-3.5 shadow-2xs sm:px-6">
                        <Button type="button" variant="outline" onClick={handleResetForm} disabled={isSubmitting} className="cursor-pointer px-4">
                            <HiOutlineArrowPath className="size-4" />
                            <span>Reset</span>
                        </Button>
                        <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                            {isSubmitting ? (
                                <>
                                    <CgSpinner className="size-4 animate-spin" />
                                    <span>{editingTransaction ? "Saving..." : "Recording..."}</span>
                                </>
                            ) : (
                                <>
                                    <HiOutlineCheck className="size-4" />
                                    <span>{editingTransaction ? "Save Changes" : "Record Transaction"}</span>
                                </>
                            )}
                        </Button>
                    </FormActions>
                </form>
            )}

            {/* ALERT DIALOG: DELETE TRANSACTION CONFIRMATION */}
            <AlertDialog open={Boolean(deletingTx)} onOpenChange={(open) => !open && setDeletingTx(null)}>
                <AlertDialogContent className="rounded-2xl max-w-md">
                    <AlertDialogHeader>
                        <div className="flex items-center gap-2 text-rose-600 mb-1">
                            <HiOutlineShieldExclamation className="size-5" />
                            <AlertDialogTitle className="text-base font-bold text-foreground">
                                Delete Transaction Entry?
                            </AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="text-xs text-muted-foreground space-y-2">
                            <span>
                                Are you sure you want to delete this{" "}
                                <strong className="text-foreground">{deletingTx?.transactionType}</strong> transaction of{" "}
                                <strong className="text-foreground">
                                    ₹{Number(deletingTx?.totalAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                                </strong>
                                ?
                            </span>
                            <br />
                            <span className="text-rose-500 font-semibold block mt-1">
                                Deleting this will automatically reverse all customer dues and account balance changes made by this entry.
                            </span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:gap-0 mt-3">
                        <AlertDialogCancel className="h-9 text-xs font-semibold cursor-pointer rounded-lg">
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            className="h-9 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer rounded-lg"
                        >
                            Confirm Delete & Reverse
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default Transaction;
