import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
    HiOutlineBanknotes,
    HiOutlineArrowDownCircle,
    HiOutlineArrowUpCircle,
    HiOutlineArrowPath,
    HiOutlinePlus,
    HiOutlineDocumentArrowDown,
    HiOutlineUserGroup,
    HiOutlineBuildingOffice2,
    HiOutlineUser,
    HiOutlineCalendar,
    HiOutlineArrowRight,
    HiOutlineScale,
    HiOutlineDocumentText,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import { Button } from "@/components/ui/button";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import { formatINR } from "@/utils/format";
import PageHeader from "@/components/page/PageHeader";
import { useAccount } from "../accountContext";
import { useCustomer } from "@/features/customer/customerContext";
import { exportToExcel, describeDateRange } from "@/utils/excelExport";
import { getLast30DaysRange } from "@/utils/dateUtils";
import { transactionCounterparty } from "@/utils/transactionParty";
import { employeeService } from "@/features/Employee/employee.service";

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
    const gridRef = useRef(null);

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

    // Employees with an advance still owe it to the company, so they count as receivables too
    const [staffAdvances, setStaffAdvances] = useState([]);
    const fetchStaffAdvances = useCallback(
        () =>
            employeeService
                .getEmployeeList()
                .then((res) => (res?.data?.data?.employees || []).filter((e) => Number(e.advancedAmount || 0) > 0)),
        []
    );
    const loadStaffAdvances = useCallback(() => fetchStaffAdvances().then(setStaffAdvances), [fetchStaffAdvances]);
    useEffect(() => {
        let cancelled = false;
        fetchStaffAdvances()
            .then((list) => {
                if (!cancelled) setStaffAdvances(list);
            })
            .catch(() => { });
        return () => {
            cancelled = true;
        };
    }, [fetchStaffAdvances]);

    // Top pending debtors (Receivables): customers and parties only, largest first
    const topReceivables = useMemo(() => {
        return customers
            .filter((c) => Number(c.receivableAmount || 0) > 0)
            .map((c) => {
                const isFarmer = c.customerType === "Farmer";
                return {
                    key: c._id,
                    kind: isFarmer ? "farmer" : "party",
                    name: isFarmer ? c.farmerName : c.companyName || c.ownerName,
                    sub: c.contact,
                    amount: Number(c.receivableAmount || 0),
                };
            })
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 10);
    }, [customers]);

    // Top pending staff advances: employees with active advances, largest first
    const topStaffAdvances = useMemo(() => {
        return [...staffAdvances]
            .sort((a, b) => Number(b.advancedAmount || 0) - Number(a.advancedAmount || 0))
            .slice(0, 10);
    }, [staffAdvances]);

    // Top pending creditors (Payables)
    const topPayables = useMemo(() => {
        return [...customers]
            .filter((c) => Number(c.payableAmount || 0) > 0)
            .sort((a, b) => Number(b.payableAmount || 0) - Number(a.payableAmount || 0))
            .slice(0, 10);
    }, [customers]);

    // Refresh all account data
    const handleRefresh = useCallback(async () => {
        try {
            await Promise.all([
                fetchAccount(),
                fetchTransactions(dateRange.startDate, dateRange.endDate),
                getCustomerList(),
                loadStaffAdvances(),
            ]);
            toast.success("Account overview refreshed");
        } catch (error) {
            toast.error("Failed to refresh account overview", {
                description: error?.message,
            });
        }
    }, [fetchAccount, fetchTransactions, getCustomerList, loadStaffAdvances, dateRange]);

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
        // Exactly what the table shows: date range + table search, column filters and sort
        const visibleTransactions = gridRef.current?.getVisibleRows?.() ?? transactions;
        if (!visibleTransactions || visibleTransactions.length === 0) {
            toast.error("No transactions to export");
            return;
        }

        setIsExporting(true);
        try {
            const exportData = visibleTransactions.map((tx, idx) => {
                const cust = tx.custId;
                const other = cust ? null : transactionCounterparty(tx);
                const custName = cust
                    ? cust.customerType === "Farmer"
                        ? cust.farmerName
                        : `${cust.companyName || ""}${cust.ownerName ? ` (${cust.ownerName})` : ""}`
                    : other
                        ? `${other.name} (${other.sub})`
                        : "Unknown Party";
                const amount = Number(tx.totalAmount || 0);

                return {
                    sr: idx + 1,
                    date: tx.date,
                    type: tx.transactionType || "",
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
                fileName: `Account_Transactions_${dateRange.startDate}_to_${dateRange.endDate}`,
                sheetName: "Account Overview",
                title: "Accounts Overview — Transactions",
                filters: [
                    { label: "Period", value: describeDateRange(dateRange.startDate, dateRange.endDate) },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });
            toast.success("Transactions exported");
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
                    if (!cust) {
                        // Salary, advances, expenses and cleaning-team payments have no customer
                        const other = transactionCounterparty(params.data);
                        if (!other) return <span className="text-muted-foreground text-xs italic">Unknown</span>;
                        return (
                            <div className="flex justify-start items-center h-full gap-2">
                                <div className="size-7 rounded-lg flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                                    <HiOutlineUser className="size-3.5" />
                                </div>
                                <div className="min-w-0 flex flex-col justify-center h-full mt-2">
                                    <div className="font-semibold text-foreground text-xs truncate -mb-2.5">{other.name}</div>
                                    <div className="text-[11px] text-muted-foreground truncate">{other.sub}</div>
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
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Accounts Overview"
                description="Live financial summary, balance sheets, and transactional cashflow."
                actions={
                    <>
                        <Button type="button" variant="outline" onClick={handleRefresh} disabled={isLoading} className="cursor-pointer">
                            <HiOutlineArrowPath className={isLoading ? "animate-spin" : ""} />
                            <span>Refresh</span>
                        </Button>
                        <Button type="button" onClick={() => navigate("/accounts/transactions?tab=add")} className="cursor-pointer">
                            <HiOutlinePlus />
                            <span>New Transaction</span>
                        </Button>
                    </>
                }
            />

            <StatGrid columns={3}>
                <StatCard
                    label="Account Balance"
                    value={formatINR(account?.balance)}
                    caption="Live net cash & bank balance"
                    icon={HiOutlineBanknotes}
                    tone={Number(account?.balance || 0) >= 0 ? "success" : "danger"}
                    highlight
                />
                <StatCard
                    label="Total Receivable"
                    value={formatINR(account?.receivableAmount)}
                    caption="Money to collect from customers"
                    icon={HiOutlineArrowDownCircle}
                    tone="warning"
                    highlight
                    onClick={() => navigate("/accounts/receivable")}
                    title="View all receivable parties"
                />
                <StatCard
                    label="Total Payable"
                    value={formatINR(account?.payableAmount)}
                    caption="Money to pay vendors & farmers"
                    icon={HiOutlineArrowUpCircle}
                    tone="danger"
                    highlight
                    onClick={() => navigate("/accounts/payable")}
                    title="View all payable parties"
                />
            </StatGrid>

            {/* QUICK PENDING OUTSTANDINGS PREVIEW CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {/* Top Pending Receivables (Customers / Parties) */}
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex flex-col h-64">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5 shrink-0">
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

                    <div className="flex-1 overflow-y-auto pr-1 pt-2.5 space-y-2">
                        {topReceivables.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center text-xs text-muted-foreground py-4">
                                No outstanding receivables found. All dues are clear!
                            </div>
                        ) : (
                            topReceivables.map((item) => {
                                const badge = {
                                    farmer: { letter: "F", className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
                                    party: { letter: "P", className: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
                                }[item.kind] || { letter: "P", className: "bg-blue-500/10 text-blue-600 dark:text-blue-400" };
                                return (
                                    <div
                                        key={item.key}
                                        className="flex items-center justify-between p-2 rounded-lg bg-muted/40 hover:bg-muted/70 transition-colors"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className={`size-6 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${badge.className}`}>
                                                {badge.letter}
                                            </span>
                                            <div className="truncate">
                                                <div className="text-xs font-semibold text-foreground truncate">{item.name}</div>
                                                <div className="text-[10px] text-muted-foreground">{item.sub}</div>
                                            </div>
                                        </div>
                                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                            {item.amount.toLocaleString("en-IN", {
                                                minimumFractionDigits: 2,
                                            })}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Top Pending Payables */}
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex flex-col h-64">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5 shrink-0">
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

                    <div className="flex-1 overflow-y-auto pr-1 pt-2.5 space-y-2">
                        {topPayables.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center text-xs text-muted-foreground py-4">
                                No outstanding payables found. No pending liabilities!
                            </div>
                        ) : (
                            topPayables.map((cust) => {
                                const isFarmer = cust.customerType === "Farmer";
                                const name = isFarmer ? cust.farmerName : cust.companyName || cust.ownerName;
                                return (
                                    <div
                                        key={cust._id}
                                        className="flex items-center justify-between p-2 rounded-lg bg-muted/40 hover:bg-muted/70 transition-colors"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span
                                                className={`size-6 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${isFarmer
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
                            })
                        )}
                    </div>
                </div>

                {/* Top Staff Advances (Employee Advances) */}
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-xs flex flex-col h-64">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2.5 shrink-0">
                        <div className="flex items-center gap-2">
                            <div className="size-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                                <HiOutlineUserGroup className="size-4" />
                            </div>
                            <span className="font-bold text-sm text-foreground">Top Staff Advances</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate("/employees?tab=advances")}
                            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                        >
                            <span>View All</span>
                            <HiOutlineArrowRight className="size-3" />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto pr-1 pt-2.5 space-y-2">
                        {topStaffAdvances.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-center text-xs text-muted-foreground py-4">
                                No active employee advances. All advances cleared!
                            </div>
                        ) : (
                            topStaffAdvances.map((emp) => (
                                <div
                                    key={emp._id || emp.id}
                                    onClick={() => navigate("/employees?tab=advances")}
                                    className="flex items-center justify-between p-2 rounded-lg bg-muted/40 hover:bg-muted/70 transition-colors cursor-pointer"
                                    title="Open employee advances"
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="size-6 rounded flex items-center justify-center text-[10px] font-bold shrink-0 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                                            E
                                        </span>
                                        <div className="truncate">
                                            <div className="text-xs font-semibold text-foreground truncate">{emp.name}</div>
                                            <div className="text-[10px] text-muted-foreground">
                                                {[emp.employeeCode, emp.employeeType || emp.department].filter(Boolean).join(" • ") || "Advance"}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0 ml-2">
                                        {Number(emp.advancedAmount || 0).toLocaleString("en-IN", {
                                            minimumFractionDigits: 2,
                                        })}
                                    </span>
                                </div>
                            ))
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
                <div className="rounded-xl border border-border/80 bg-border/60 shadow-2xs overflow-hidden">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-px">
                        {/* 1. Transactions Count */}
                        <div className="bg-card p-3 sm:p-4 flex flex-col justify-between gap-1.5 hover:bg-muted/20 transition-colors">
                            <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="size-5 sm:size-6 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                                        <HiOutlineDocumentText className="size-3.5 sm:size-4" />
                                    </span>
                                    <span className="text-[10px] sm:text-[11px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                                        Transactions
                                    </span>
                                </div>
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                                    TOTAL
                                </span>
                            </div>
                            <div className="text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-foreground tabular-nums whitespace-nowrap">
                                {periodStats.totalTransactions}
                            </div>
                            <span className="text-[10px] sm:text-[11px] text-muted-foreground block truncate">
                                {periodStats.creditCount} in • {periodStats.debitCount} out
                            </span>
                        </div>

                        {/* 2. Total Credits (IN) */}
                        <div className="bg-card p-3 sm:p-4 flex flex-col justify-between gap-1.5 hover:bg-muted/20 transition-colors">
                            <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="size-5 sm:size-6 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                        <HiOutlineArrowDownCircle className="size-3.5 sm:size-4" />
                                    </span>
                                    <span className="text-[10px] sm:text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider truncate">
                                        Credits
                                    </span>
                                </div>
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                                    IN
                                </span>
                            </div>
                            <div className="text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                +₹{periodStats.totalCredit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] sm:text-[11px] text-emerald-700/80 dark:text-emerald-400/80 block truncate">
                                {periodStats.creditCount} {periodStats.creditCount === 1 ? "receipt" : "receipts"}
                            </span>
                        </div>

                        {/* 3. Total Debits (OUT) */}
                        <div className="bg-card p-3 sm:p-4 flex flex-col justify-between gap-1.5 hover:bg-muted/20 transition-colors">
                            <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="size-5 sm:size-6 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                                        <HiOutlineArrowUpCircle className="size-3.5 sm:size-4" />
                                    </span>
                                    <span className="text-[10px] sm:text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider truncate">
                                        Debits
                                    </span>
                                </div>
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                                    OUT
                                </span>
                            </div>
                            <div className="text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                                -₹{periodStats.totalDebit.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] sm:text-[11px] text-rose-700/80 dark:text-rose-400/80 block truncate">
                                {periodStats.debitCount} {periodStats.debitCount === 1 ? "payment" : "payments"}
                            </span>
                        </div>

                        {/* 4. Net Cash Flow */}
                        <div className="bg-card p-3 sm:p-4 flex flex-col justify-between gap-1.5 hover:bg-muted/20 transition-colors">
                            <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                        className={`size-5 sm:size-6 rounded-md flex items-center justify-center shrink-0 ${periodStats.netCashFlow >= 0
                                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                            : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                            }`}
                                    >
                                        <HiOutlineScale className="size-3.5 sm:size-4" />
                                    </span>
                                    <span className="text-[10px] sm:text-[11px] font-bold text-foreground uppercase tracking-wider truncate">
                                        Net Flow
                                    </span>
                                </div>
                                <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${periodStats.netCashFlow >= 0
                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                        }`}
                                >
                                    {periodStats.netCashFlow >= 0 ? "SURPLUS" : "DEFICIT"}
                                </span>
                            </div>
                            <div
                                className={`text-sm sm:text-base lg:text-lg font-extrabold tracking-tight tabular-nums whitespace-nowrap ${periodStats.netCashFlow >= 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                    }`}
                            >
                                {periodStats.netCashFlow >= 0 ? "+" : "-"}₹{Math.abs(periodStats.netCashFlow).toLocaleString("en-IN", {
                                    minimumFractionDigits: 2,
                                })}
                            </div>
                            <span className="text-[10px] sm:text-[11px] text-muted-foreground block truncate">
                                Net period movement
                            </span>
                        </div>
                    </div>
                </div>

                {/* Transactions Table for selected date range */}
                <AgGridTable
                    ref={gridRef}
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
