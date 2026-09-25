import { useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
    HiOutlineBanknotes,
    HiOutlineArrowDownCircle,
    HiOutlineArrowUpCircle,
    HiOutlineCurrencyRupee,
    HiOutlineArrowPath,
    HiOutlinePlus,
    HiOutlineDocumentArrowDown,
    HiOutlineUserGroup,
    HiOutlineBuildingOffice2,
    HiOutlineUser,
    HiOutlineCalendar,
    HiOutlineArrowRight,
    HiOutlineScale,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import { Button } from "@/components/ui/button";
import { useAccount } from "../accountContext";
import { useCustomer } from "@/features/customer/customerContext";
import { exportToExcel } from "@/utils/excelExport";
import { getLast30DaysRange } from "@/utils/dateUtils";

export const Overview = () => {
    const navigate = useNavigate();
    const {
        account,
        transactions,
        isAccountLoading,
        isTransactionsLoading,
        fetchAccount,
        fetchTransactions,
    } = useAccount();

    const { customers, isLoading: isCustomersLoading, getCustomerList } = useCustomer();

    const defaultRange = useMemo(() => getLast30DaysRange(), []);
    const [dateRange, setDateRange] = useState({
        startDate: defaultRange.startDate,
        endDate: defaultRange.endDate,
        label: "Last 30 Days",
    });
    const [isExporting, setIsExporting] = useState(false);

    // Filtered transaction calculations for the active date range
    const periodStats = useMemo(() => {
        let totalCredit = 0;
        let totalDebit = 0;
        let creditCount = 0;
        let debitCount = 0;

        transactions.forEach((tx) => {
            const amount = Number(tx.totalAmount || 0);
            if (tx.transactionType === "Credit") {
                totalCredit += amount;
                creditCount += 1;
            } else if (tx.transactionType === "Debit") {
                totalDebit += amount;
                debitCount += 1;
            }
        });

        const netCashFlow = totalCredit - totalDebit;

        return {
            totalCredit,
            totalDebit,
            creditCount,
            debitCount,
            netCashFlow,
            totalTransactions: transactions.length,
        };
    }, [transactions]);

    // Top pending debtors (Receivables)
    const topReceivables = useMemo(() => {
        return [...customers]
            .filter((c) => Number(c.receivableAmount || 0) > 0)
            .sort((a, b) => Number(b.receivableAmount || 0) - Number(a.receivableAmount || 0))
            .slice(0, 5);
    }, [customers]);

    // Top pending creditors (Payables)
    const topPayables = useMemo(() => {
        return [...customers]
            .filter((c) => Number(c.payableAmount || 0) > 0)
            .sort((a, b) => Number(b.payableAmount || 0) - Number(a.payableAmount || 0))
            .slice(0, 5);
    }, [customers]);

    // Refresh all account data
    const handleRefresh = useCallback(async () => {
        try {
            await Promise.all([
                fetchAccount(),
                fetchTransactions(dateRange.startDate, dateRange.endDate),
                getCustomerList(),
            ]);
            toast.success("Account Overview Refreshed");
        } catch (error) {
            toast.error("Failed to refresh account overview", {
                description: error?.message,
            });
        }
    }, [fetchAccount, fetchTransactions, getCustomerList, dateRange]);

    // Date range change handler
    const handleDateRangeChange = useCallback(
        (range) => {
            setDateRange(range);
            if (range.startDate && range.endDate) {
                fetchTransactions(range.startDate, range.endDate);
            }
        },
        [fetchTransactions]
    );

    // Export transactions to Excel
    const handleExportExcel = useCallback(async () => {
        if (!transactions || transactions.length === 0) {
            toast.error("No transactions to export");
            return;
        }

        setIsExporting(true);
        try {
            const exportData = transactions.map((tx, idx) => {
                const cust = tx.custId;
                const custName = cust
                    ? cust.customerType === "Farmer"
                        ? cust.farmerName
                        : `${cust.companyName || ""}${cust.ownerName ? ` (${cust.ownerName})` : ""}`
                    : "Unknown Party";

                return {
                    "Sr. No": idx + 1,
                    Date: tx.date ? new Date(tx.date).toLocaleDateString("en-IN") : "-",
                    Type: tx.transactionType || "-",
                    Customer: custName,
                    "Customer Type": cust?.customerType || "-",
                    Contact: cust?.contact || "-",
                    Mode: tx.transactionMode || tx.paymentMode || "-",
                    "Amount (INR)": Number(tx.totalAmount || 0).toFixed(2),
                    Remark: tx.remark || "-",
                    "Created By": tx.createdBy?.name || "-",
                };
            });

            await exportToExcel(exportData, `Account_Transactions_${dateRange.startDate}_to_${dateRange.endDate}`);
            toast.success("Transactions exported successfully");
        } catch (err) {
            toast.error("Export failed", { description: err.message });
        } finally {
            setIsExporting(false);
        }
    }, [transactions, dateRange]);

    // AG Grid Column Definitions for Transactions in Overview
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
                headerName: "Date",
                field: "date",
                width: 130,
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
                width: 140,
                minWidth: 100,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isCredit = params.value === "Credit";
                    return (
                        <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 mt-2 rounded-md text-xs font-medium select-none ${isCredit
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
                minWidth: 200,
                flex: 1.5,
                cellRenderer: (params) => {
                    const cust = params.data?.custId;
                    if (!cust) return <span className="text-muted-foreground text-xs italic">Unknown</span>;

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
                                    ? "text-emerald-600 dark:text-emerald-400"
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
                        <span className="inline-block mt-2 px-2 py-0.5 rounded-md text-xs font-semibold bg-muted text-muted-foreground border border-border/80">
                            {mode}
                        </span>
                    );
                },
            },
            {
                headerName: "Amount (₹)",
                field: "totalAmount",
                width: 140,
                minWidth: 120,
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
                            {isCredit ? "+" : "-"}₹{amt}
                        </span>
                    );
                },
            },
            {
                headerName: "Remark",
                field: "remark",
                minWidth: 150,
                flex: 1,
                cellClass: "text-xs text-muted-foreground truncate",
                valueFormatter: (params) => params.value || "-",
            },
        ];
    }, []);

    const isLoading = isAccountLoading || isTransactionsLoading || isCustomersLoading;

    return (
        <div className="w-full space-y-4">
            {/* Header with Quick Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/80 rounded-2xl p-4 sm:p-5 shadow-xs">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <div className="size-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                            <HiOutlineBanknotes className="size-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-foreground tracking-tight">Accounts Overview</h1>
                            <p className="text-xs text-muted-foreground">
                                Live financial summary, balance sheets, and transactional cashflow.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRefresh}
                        disabled={isLoading}
                        className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer rounded-lg border-border/80 shadow-xs"
                    >
                        <HiOutlineArrowPath className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
                        <span>Refresh</span>
                    </Button>

                    <Button
                        type="button"
                        onClick={() => navigate("/accounts/transactions?tab=add")}
                        className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                    >
                        <HiOutlinePlus className="w-4 h-4" />
                        <span>New Transaction</span>
                    </Button>
                </div>
            </div>

            {/* TOP 3 MAIN ACCOUNT FINANCIAL METRICS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 lg:gap-4">
                {/* 1. Account Balance */}
                <div className="bg-card border border-border/80 rounded-xl p-4 sm:p-5 shadow-xs flex items-center justify-between group hover:border-indigo-500/40 transition-colors">
                    <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Account Balance
                        </p>
                        <p
                            className={`text-2xl sm:text-3xl font-bold tracking-tight truncate ${Number(account?.balance || 0) >= 0
                                ? "text-indigo-600 dark:text-indigo-400"
                                : "text-rose-600 dark:text-rose-400"
                                }`}
                        >
                            ₹{Number(account?.balance || 0).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                            </span>
                            <span>Live Net Cash & Bank Vault</span>
                        </div>
                    </div>
                    <div className="size-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <HiOutlineBanknotes className="size-6" />
                    </div>
                </div>

                {/* 2. Total Receivable */}
                <div
                    onClick={() => navigate("/accounts/receivable")}
                    className="bg-card border border-border/80 rounded-xl p-4 sm:p-5 shadow-xs flex items-center justify-between group hover:border-amber-500/40 transition-all cursor-pointer"
                    title="Click to view all Receivable parties"
                >
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Total Receivable
                            </p>
                            <HiOutlineArrowRight className="size-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <p className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400 tracking-tight truncate">
                            ₹{Number(account?.receivableAmount || 0).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}
                        </p>
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <HiOutlineArrowDownCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>Money to collect from customers</span>
                        </p>
                    </div>
                    <div className="size-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <HiOutlineCurrencyRupee className="size-6" />
                    </div>
                </div>

                {/* 3. Total Payable */}
                <div
                    onClick={() => navigate("/accounts/payable")}
                    className="bg-card border border-border/80 rounded-xl p-4 sm:p-5 shadow-xs flex items-center justify-between group hover:border-rose-500/40 transition-all cursor-pointer"
                    title="Click to view all Payable parties"
                >
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Total Payable
                            </p>
                            <HiOutlineArrowRight className="size-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <p className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400 tracking-tight truncate">
                            ₹{Number(account?.payableAmount || 0).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}
                        </p>
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <HiOutlineArrowUpCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Money to disburse to vendors/farmers</span>
                        </p>
                    </div>
                    <div className="size-12 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <HiOutlineCurrencyRupee className="size-6" />
                    </div>
                </div>
            </div>

            {/* QUICK PENDING OUTSTANDINGS PREVIEW CARDS */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Top 5 Pending Receivables */}
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex flex-col justify-between">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                            <div className="flex items-center gap-2">
                                <div className="size-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                                    <HiOutlineArrowDownCircle className="size-4" />
                                </div>
                                <span className="font-bold text-sm text-foreground">Top Pending Receivables</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate("/accounts/receivable")}
                                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <span>View All</span>
                                <HiOutlineArrowRight className="size-3" />
                            </button>
                        </div>

                        {topReceivables.length === 0 ? (
                            <div className="py-6 text-center text-xs text-muted-foreground">
                                No outstanding receivables found. All dues are clear!
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {topReceivables.map((cust) => {
                                    const isFarmer = cust.customerType === "Farmer";
                                    const name = isFarmer ? cust.farmerName : cust.companyName || cust.ownerName;
                                    return (
                                        <div
                                            key={cust._id}
                                            className="flex items-center justify-between p-2 rounded-lg bg-muted/40 hover:bg-muted/70 transition-colors"
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={`size-6 rounded flex items-center justify-center text-[10px] font-bold ${isFarmer
                                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                                        : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                                        }`}
                                                >
                                                    {isFarmer ? "F" : "P"}
                                                </span>
                                                <div className="truncate">
                                                    <div className="text-xs font-semibold text-foreground truncate">{name}</div>
                                                    <div className="text-[10px] text-muted-foreground">{cust.contact}</div>
                                                </div>
                                            </div>
                                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                                {Number(cust.receivableAmount || 0).toLocaleString("en-IN", {
                                                    minimumFractionDigits: 2,
                                                })}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Top 5 Pending Payables */}
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex flex-col justify-between">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
                            <div className="flex items-center gap-2">
                                <div className="size-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                    <HiOutlineArrowUpCircle className="size-4" />
                                </div>
                                <span className="font-bold text-sm text-foreground">Top Pending Payables</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate("/accounts/payable")}
                                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <span>View All</span>
                                <HiOutlineArrowRight className="size-3" />
                            </button>
                        </div>

                        {topPayables.length === 0 ? (
                            <div className="py-6 text-center text-xs text-muted-foreground">
                                No outstanding payables found. No pending liabilities!
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {topPayables.map((cust) => {
                                    const isFarmer = cust.customerType === "Farmer";
                                    const name = isFarmer ? cust.farmerName : cust.companyName || cust.ownerName;
                                    return (
                                        <div
                                            key={cust._id}
                                            className="flex items-center justify-between p-2 rounded-lg bg-muted/40 hover:bg-muted/70 transition-colors"
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={`size-6 rounded flex items-center justify-center text-[10px] font-bold ${isFarmer
                                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                                        : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                                        }`}
                                                >
                                                    {isFarmer ? "F" : "P"}
                                                </span>
                                                <div className="truncate">
                                                    <div className="text-xs font-semibold text-foreground truncate">{name}</div>
                                                    <div className="text-[10px] text-muted-foreground">{cust.contact}</div>
                                                </div>
                                            </div>
                                            <span className="text-xs font-bold text-rose-600 dark:text-rose-400 shrink-0 ml-2">
                                                {Number(cust.payableAmount || 0).toLocaleString("en-IN", {
                                                    minimumFractionDigits: 2,
                                                })}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* DATE RANGE FILTER & PERIOD MOVEMENT STATS */}
            <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                        <HiOutlineCalendar className="size-4 text-primary shrink-0" />
                        <h2 className="text-sm font-bold text-foreground">
                            Transactions Range ({dateRange.label || "Selected Period"})
                        </h2>
                    </div>

                    {/* Responsive Date Filter Component */}
                    <DateFilter
                        value={dateRange}
                        onChange={handleDateRangeChange}
                        className="w-full sm:w-auto"
                    />
                </div>

                {/* Period Cashflow Movement Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-card border border-border/80 rounded-xl p-3 shadow-2xs">
                    <div>
                        <div className="text-[10px] uppercase font-bold text-muted-foreground">Transactions</div>
                        <div className="text-base font-bold text-foreground">{periodStats.totalTransactions}</div>
                    </div>
                    <div>
                        <div className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">Total Credits (IN)</div>
                        <div className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                            +₹{periodStats.totalCredit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </div>
                    </div>
                    <div>
                        <div className="text-[10px] uppercase font-bold text-rose-600 dark:text-rose-400">Total Debits (OUT)</div>
                        <div className="text-base font-bold text-rose-600 dark:text-rose-400">
                            -₹{periodStats.totalDebit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </div>
                    </div>
                    <div>
                        <div className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400">Net Flow</div>
                        <div
                            className={`text-base font-bold ${periodStats.netCashFlow >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                                }`}
                        >
                            {periodStats.netCashFlow >= 0 ? "+" : "-"}₹{Math.abs(periodStats.netCashFlow).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                            })}
                        </div>
                    </div>
                </div>

                {/* Transactions Table for selected date range */}
                <AgGridTable
                    rowData={transactions}
                    columnDefs={columnDefs}
                    isLoading={isTransactionsLoading}
                    enableSearch={true}
                    searchPlaceholder="Search transactions by party, mode, amount..."
                    enableExport={false}
                    pagination={true}
                    pageSize={10}
                    height="calc(100vh - 420px)"
                    noRowsMessage="No transactions found for the selected date range."
                    toolbarActions={
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleExportExcel}
                                disabled={isExporting || transactions.length === 0}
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

                            <Button
                                type="button"
                                size="sm"
                                onClick={() => navigate("/accounts/transactions")}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer rounded-lg bg-muted text-foreground hover:bg-muted/80 shadow-xs"
                            >
                                <span>Full Ledger</span>
                                <HiOutlineArrowRight className="size-3.5" />
                            </Button>
                        </div>
                    }
                />
            </div>
        </div>
    );
};

export default Overview;
