import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import {
    HiOutlineArrowPath,
    HiOutlineBanknotes,
    HiOutlineDocumentArrowDown,
    HiOutlineExclamationTriangle,
    HiOutlineEye,
    HiOutlinePencilSquare,
    HiOutlinePlus,
    HiOutlineReceiptPercent,
    HiOutlineRectangleStack,
    HiOutlineTag,
    HiOutlineTrash,
} from "react-icons/hi2";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import FilterBar, { FilterSelect } from "@/components/page/FilterBar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { PAYMENT_MODE_OPTIONS, optionLabel } from "@/config/filters";
import { EXPENSE_CATEGORIES } from "@/validations/constants";
import { formatDateIN, formatINR } from "@/utils/format";
import { getLast30DaysRange } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";
import { describeDateRange, exportToExcel } from "@/utils/excelExport";
import { useAuth } from "@/features/auth/authContext";
import { expenseService } from "../expense.service";
import ExpenseForm from "../components/ExpenseForm";

const LIST_PATH = "/expense";
const FORM_PATH = "/expense/add-expense";
const EDIT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

const CATEGORY_OPTIONS = [{ value: "ALL", label: "All categories" }, ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))];

const CENTER = "flex items-center justify-center text-center text-xs";
const HEADER_CENTER = "text-center flex items-center justify-center font-bold text-xs";
const money = (p) => formatINR(p.value);
const itemsSummary = (expense) => (expense.items || []).map((i) => i.description).join(", ");

/** Why this expense can't be changed by the current user, or "" when it can. */
const lockReason = (expense, userId) => {
    const creatorId = expense.createdBy?._id || expense.createdBy;
    if (String(creatorId) !== String(userId)) return "Only the user who recorded this expense can change it";
    if (Date.now() - new Date(expense.createdAt || expense.date).getTime() > EDIT_WINDOW_MS) return "Locked: expenses can be changed only within 2 days";
    return "";
};

const ExpenseDetails = ({ expense }) => {
    const isGst = expense.billType === "GST";
    return (
        <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border/70 bg-muted/20 p-3 sm:grid-cols-3">
                {[
                    ["Date", formatDateIN(expense.date)],
                    ["Category", expense.category],
                    ["Payment Mode", expense.paymentMode],
                    ["Paid To", expense.paidTo || "—"],
                    ["Bill No.", expense.billNo || "—"],
                    ["Bill Type", isGst ? "GST" : "Normal"],
                ].map(([label, value]) => (
                    <div key={label}>
                        <span className="block text-[11px] text-muted-foreground">{label}</span>
                        <span className="font-semibold text-foreground">{value}</span>
                    </div>
                ))}
            </div>

            <div className="overflow-x-auto rounded-lg border border-border/70">
                <table className="w-full text-left">
                    <thead className="bg-muted/40 text-[11px] text-muted-foreground uppercase">
                        <tr>
                            <th className="px-3 py-2 font-semibold">For What</th>
                            <th className="px-3 py-2 text-right font-semibold">Qty</th>
                            <th className="px-3 py-2 text-right font-semibold">Rate</th>
                            {isGst && <th className="px-3 py-2 text-right font-semibold">CGST</th>}
                            {isGst && <th className="px-3 py-2 text-right font-semibold">SGST</th>}
                            <th className="px-3 py-2 text-right font-semibold">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(expense.items || []).map((item) => (
                            <tr key={item._id} className="border-t border-border/60">
                                <td className="px-3 py-2 font-medium text-foreground">{item.description}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{Number(item.quantity).toLocaleString("en-IN")}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{formatINR(item.rate)}</td>
                                {isGst && (
                                    <td className="px-3 py-2 text-right tabular-nums">
                                        {formatINR(item.cgstAmount)} <span className="text-muted-foreground">({item.cgst}%)</span>
                                    </td>
                                )}
                                {isGst && (
                                    <td className="px-3 py-2 text-right tabular-nums">
                                        {formatINR(item.sgstAmount)} <span className="text-muted-foreground">({item.sgst}%)</span>
                                    </td>
                                )}
                                <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatINR(item.total)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="ml-auto max-w-xs space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3">
                <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="font-semibold text-foreground tabular-nums">{formatINR(expense.subTotal)}</span>
                </div>
                {isGst && (
                    <div className="flex justify-between text-muted-foreground">
                        <span>CGST + SGST</span>
                        <span className="font-semibold text-foreground tabular-nums">{formatINR(Number(expense.cgstAmount) + Number(expense.sgstAmount))}</span>
                    </div>
                )}
                <div className="flex justify-between border-t border-border pt-1.5 text-sm font-black">
                    <span>Total</span>
                    <span className="text-rose-600 tabular-nums dark:text-rose-400">{formatINR(expense.totalAmount)}</span>
                </div>
            </div>

            {expense.remark && <p className="text-muted-foreground">Remark: {expense.remark}</p>}
            <p className="text-[11px] text-muted-foreground">Recorded by {expense.createdBy?.name || "—"}</p>
        </div>
    );
};

export const ExpensePage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useAuth();
    const userId = user?._id || user?.id;
    const activeTab = location.pathname.startsWith(FORM_PATH) ? "form" : "list";

    const [dateRange, setDateRange] = useState(() => getLast30DaysRange());
    const [categoryFilter, setCategoryFilter] = useState("ALL");
    const [modeFilter, setModeFilter] = useState("ALL");
    const [expenses, setExpenses] = useState([]);
    const [reloadToken, setReloadToken] = useState(0);
    const [loadedKey, setLoadedKey] = useState(null);
    const [isExporting, setIsExporting] = useState(false);

    const [editing, setEditing] = useState(null);
    const [viewing, setViewing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const gridRef = useRef(null);

    const requestKey = `${dateRange.startDate}|${dateRange.endDate}|${reloadToken}`;
    const isLoading = loadedKey !== requestKey;
    const reload = useCallback(() => setReloadToken((n) => n + 1), []);

    useEffect(() => {
        let cancelled = false;
        const key = `${dateRange.startDate}|${dateRange.endDate}|${reloadToken}`;
        expenseService
            .getExpenses({ startDate: dateRange.startDate, endDate: dateRange.endDate })
            .then((res) => {
                if (!cancelled) setExpenses(res?.data?.data?.expenses || []);
            })
            .catch((err) => {
                if (cancelled) return;
                const { title, message } = errorFormatter(err);
                toast.error(title || "Failed to load expenses", { description: message });
            })
            .finally(() => {
                if (!cancelled) setLoadedKey(key);
            });
        return () => {
            cancelled = true;
        };
    }, [dateRange.startDate, dateRange.endDate, reloadToken]);

    const filtered = useMemo(
        () =>
            expenses.filter(
                (e) => (categoryFilter === "ALL" || e.category === categoryFilter) && (modeFilter === "ALL" || e.paymentMode === modeFilter),
            ),
        [expenses, categoryFilter, modeFilter],
    );

    const stats = useMemo(() => {
        const total = filtered.reduce((s, e) => s + Number(e.totalAmount || 0), 0);
        const tax = filtered.reduce((s, e) => s + Number(e.cgstAmount || 0) + Number(e.sgstAmount || 0), 0);
        const byCategory = new Map();
        for (const e of filtered) byCategory.set(e.category, (byCategory.get(e.category) || 0) + Number(e.totalAmount || 0));
        const categories = [...byCategory.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
        return { total, tax, count: filtered.length, categories };
    }, [filtered]);

    // ---------------------------- Navigation ----------------------------
    const openForm = useCallback(
        (expense = null) => {
            setEditing(expense);
            navigate(FORM_PATH);
        },
        [navigate],
    );

    const backToList = useCallback(() => {
        setEditing(null);
        navigate(LIST_PATH);
    }, [navigate]);

    const handleSaved = useCallback(() => {
        backToList();
        reload();
    }, [backToList, reload]);

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setIsDeleting(true);
        try {
            await expenseService.deleteExpense(deleteTarget._id);
            toast.success("Expense deleted", { description: `${formatINR(deleteTarget.totalAmount)} returned to the account.` });
            setDeleteTarget(null);
            reload();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Delete failed", { description: message });
        } finally {
            setIsDeleting(false);
        }
    };

    // ---------------------------- Grid ----------------------------
    const columnDefs = useMemo(
        () => [
            {
                headerName: "#",
                valueGetter: (p) => (p.node ? `${p.node.rowIndex + 1}.` : ""),
                width: 55,
                minWidth: 50,
                maxWidth: 65,
                sortable: false,
                filter: false,
                cellClass: "font-mono font-semibold text-muted-foreground text-xs flex items-center justify-center",
                headerClass: HEADER_CENTER,
            },
            {
                headerName: "Actions",
                width: 120,
                minWidth: 110,
                sortable: false,
                filter: false,
                cellRenderer: (p) => {
                    const expense = p.data;
                    if (!expense) return null;
                    const locked = lockReason(expense, userId);
                    return (
                        <div className="flex h-full items-center gap-1">
                            <button type="button" onClick={() => setViewing(expense)} title="View expense" className="cursor-pointer rounded-md p-1.5 text-primary hover:bg-primary/10">
                                <HiOutlineEye className="size-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => openForm(expense)}
                                disabled={Boolean(locked)}
                                title={locked || "Edit expense"}
                                className="cursor-pointer rounded-md p-1.5 text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                                <HiOutlinePencilSquare className="size-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(expense)}
                                disabled={Boolean(locked)}
                                title={locked || "Delete expense"}
                                className="cursor-pointer rounded-md p-1.5 text-red-600 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-35 dark:text-red-400"
                            >
                                <HiOutlineTrash className="size-4" />
                            </button>
                        </div>
                    );
                },
            },
            { headerName: "Expense No", field: "expenseNo", width: 125, minWidth: 110, cellClass: "font-mono text-xs font-semibold text-primary flex items-center" },
            { headerName: "Date", field: "date", width: 120, minWidth: 110, cellClass: "text-xs flex items-center", valueFormatter: (p) => formatDateIN(p.value) },
            {
                headerName: "Category",
                field: "category",
                width: 170,
                minWidth: 150,
                cellRenderer: (p) => (
                    <span className="inline-flex items-center rounded-md border border-border/80 bg-muted px-2 py-0.5 text-xs font-medium text-foreground">{p.value}</span>
                ),
            },
            {
                headerName: "For What",
                field: "items",
                flex: 1.5,
                minWidth: 200,
                valueGetter: (p) => itemsSummary(p.data || {}),
                cellRenderer: (p) => (
                    <div className="flex h-full flex-col justify-center py-1 leading-tight">
                        <span className="truncate text-xs font-semibold text-foreground">{p.value}</span>
                        {p.data?.paidTo && <span className="mt-0.5 truncate text-[11px] text-muted-foreground">Paid to {p.data.paidTo}</span>}
                    </div>
                ),
            },
            { headerName: "Bill No", field: "billNo", width: 115, minWidth: 100, cellClass: "text-xs flex items-center", valueFormatter: (p) => p.value || "—" },
            {
                headerName: "Mode",
                field: "paymentMode",
                width: 100,
                minWidth: 90,
                cellClass: CENTER,
                headerClass: HEADER_CENTER,
                cellRenderer: (p) => (
                    <span className="inline-block rounded-md border border-border/80 bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{p.value}</span>
                ),
            },
            {
                headerName: "GST",
                width: 110,
                minWidth: 95,
                cellClass: CENTER,
                headerClass: HEADER_CENTER,
                valueGetter: (p) => Number(p.data?.cgstAmount || 0) + Number(p.data?.sgstAmount || 0),
                valueFormatter: (p) => (p.value ? formatINR(p.value) : "—"),
            },
            {
                headerName: "Amount",
                field: "totalAmount",
                width: 135,
                minWidth: 115,
                cellClass: `${CENTER} font-bold text-rose-600 dark:text-rose-400`,
                headerClass: HEADER_CENTER,
                valueFormatter: money,
            },
            { headerName: "Added By", field: "createdBy.name", width: 125, minWidth: 110, cellClass: "text-xs flex items-center" },
        ],
        [userId, openForm],
    );

    const handleExport = async () => {
        const rows = gridRef.current?.getVisibleRows?.() ?? filtered;
        if (!rows.length) {
            toast.error("No expenses to export");
            return;
        }
        setIsExporting(true);
        try {
            await exportToExcel({
                data: rows.map((e) => ({
                    ...e,
                    forWhat: itemsSummary(e),
                    tax: Number(e.cgstAmount || 0) + Number(e.sgstAmount || 0),
                    addedBy: e.createdBy?.name || "",
                })),
                columns: [
                    { header: "#", key: "index", type: "index", formatter: (_, __, i) => i + 1 },
                    { header: "Expense No", key: "expenseNo" },
                    { header: "Date", key: "date", type: "date" },
                    { header: "Category", key: "category" },
                    { header: "For What", key: "forWhat" },
                    { header: "Paid To", key: "paidTo" },
                    { header: "Bill No", key: "billNo" },
                    { header: "Mode", key: "paymentMode" },
                    { header: "Subtotal (Rs.)", key: "subTotal", type: "currency", total: true },
                    { header: "GST (Rs.)", key: "tax", type: "currency", total: true },
                    { header: "Amount (Rs.)", key: "totalAmount", type: "currency", total: true },
                    { header: "Remark", key: "remark" },
                    { header: "Added By", key: "addedBy" },
                ],
                fileName: `Expenses_${dateRange.startDate}_to_${dateRange.endDate}`,
                sheetName: "Expenses",
                title: "Expenses",
                filters: [
                    { label: "Period", value: describeDateRange(dateRange.startDate, dateRange.endDate) },
                    { label: "Category", value: optionLabel(CATEGORY_OPTIONS, categoryFilter) },
                    { label: "Mode", value: optionLabel(PAYMENT_MODE_OPTIONS, modeFilter) },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });
            toast.success("Excel file exported");
        } catch (err) {
            toast.error("Export failed", { description: err?.message || "Could not export expenses." });
        } finally {
            setIsExporting(false);
        }
    };

    const topCategory = stats.categories[0];

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Expenses"
                description="Record money spent on light bill, rent, petrol and more. Every expense is debited from the account."
                actions={
                    activeTab === "list" && (
                        <Button type="button" onClick={() => openForm(null)} className="h-9 cursor-pointer gap-1.5 text-[13px]">
                            <HiOutlinePlus className="size-4" />
                            Add Expense
                        </Button>
                    )
                }
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={(tab) => (tab === "form" ? activeTab !== "form" && openForm(null) : backToList())}
                        items={[
                            { value: "list", label: "Expenses", count: expenses.length },
                            editing ? { value: "form", label: "Edit Expense", status: "Editing" } : { value: "form", label: "Add Expense" },
                        ]}
                    />
                }
            />

            {activeTab === "form" ? (
                <ExpenseForm key={editing?._id || "new"} expense={editing} onCancel={backToList} onSuccess={handleSaved} />
            ) : (
                <>
                    <StatGrid>
                        <StatCard
                            label="Total Spent"
                            value={formatINR(stats.total, 0)}
                            caption={dateRange.label || "Selected period"}
                            icon={HiOutlineBanknotes}
                            tone="danger"
                            highlight
                        />
                        <StatCard label="Entries" value={stats.count} caption="Expenses recorded" icon={HiOutlineRectangleStack} tone="neutral" />
                        <StatCard label="GST Paid" value={formatINR(stats.tax, 0)} caption="CGST + SGST on GST bills" icon={HiOutlineReceiptPercent} tone="purple" />
                        <StatCard
                            label="Top Category"
                            value={topCategory ? topCategory.category : "—"}
                            caption={topCategory ? formatINR(topCategory.amount, 0) : "No expenses yet"}
                            icon={HiOutlineTag}
                            tone="brand"
                        />
                    </StatGrid>

                    {stats.categories.length > 0 && (
                        <div className="rounded-xl border border-border bg-card p-3 shadow-2xs">
                            <p className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Spent by category</p>
                            <div className="flex flex-wrap gap-2">
                                {stats.categories.map(({ category, amount }) => {
                                    const active = categoryFilter === category;
                                    return (
                                        <button
                                            key={category}
                                            type="button"
                                            onClick={() => setCategoryFilter(active ? "ALL" : category)}
                                            title={active ? "Show all categories" : `Show only ${category}`}
                                            className={cn(
                                                "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
                                                active ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-muted/30 hover:bg-muted",
                                            )}
                                        >
                                            <span className="font-medium">{category}</span>
                                            <span className="font-bold tabular-nums">{formatINR(amount, 0)}</span>
                                            {stats.total > 0 && (
                                                <span className="text-[11px] text-muted-foreground">{Math.round((amount / stats.total) * 100)}%</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <FilterBar>
                        <DateFilter className="contents" value={dateRange} onChange={setDateRange} />
                        <FilterSelect label="Category" value={categoryFilter} onChange={setCategoryFilter} options={CATEGORY_OPTIONS} />
                        <FilterSelect label="Payment mode" value={modeFilter} onChange={setModeFilter} options={PAYMENT_MODE_OPTIONS} />
                    </FilterBar>

                    <AgGridTable
                        ref={gridRef}
                        rowData={filtered}
                        columnDefs={columnDefs}
                        getRowId={(p) => String(p.data._id)}
                        isLoading={isLoading}
                        enableSearch
                        searchPlaceholder="Search by item, paid to, bill no..."
                        enableExport={false}
                        pageSize={15}
                        pageSizeOptions={[10, 15, 25, 50, 100]}
                        height="calc(100vh - 380px)"
                        noRowsMessage="No expenses found for this period."
                        toolbarActions={
                            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={reload}
                                    disabled={isLoading}
                                    className="h-9 cursor-pointer justify-center gap-1.5 rounded-lg border-border/80 px-3 text-xs font-semibold shadow-xs"
                                >
                                    <HiOutlineArrowPath className={cn("size-4", isLoading && "animate-spin")} />
                                    <span>Refresh</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleExport}
                                    disabled={isExporting || filtered.length === 0}
                                    className="h-9 cursor-pointer justify-center gap-1.5 rounded-lg border-border/80 px-3 text-xs font-semibold shadow-xs"
                                >
                                    {isExporting ? <CgSpinner className="size-4 animate-spin text-primary" /> : <HiOutlineDocumentArrowDown className="size-4 text-primary" />}
                                    <span>Export Excel</span>
                                </Button>
                            </div>
                        }
                    />
                </>
            )}

            <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
                <DialogContent className="w-[95vw] border border-border bg-card sm:max-w-2xl">
                    <DialogHeader className="border-b border-border/80 pb-3">
                        <DialogTitle className="text-base font-semibold text-foreground">Expense {viewing?.expenseNo}</DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            {viewing?.category} &bull; {formatINR(viewing?.totalAmount)}
                        </DialogDescription>
                    </DialogHeader>
                    {viewing && <ExpenseDetails expense={viewing} />}
                </DialogContent>
            </Dialog>

            <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent className="border border-border bg-card">
                    <AlertDialogHeader>
                        <div className="flex items-center gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400">
                                <HiOutlineExclamationTriangle className="size-5" />
                            </div>
                            <AlertDialogTitle className="font-bold text-foreground">Delete expense {deleteTarget?.expenseNo}?</AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="pt-1 text-xs text-muted-foreground">
                            {deleteTarget?.category} of {formatINR(deleteTarget?.totalAmount)} on {formatDateIN(deleteTarget?.date)} will be deleted. The
                            amount is returned to the account and its transaction removed.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex flex-row items-center justify-end gap-2">
                        <AlertDialogCancel disabled={isDeleting} className="h-9 cursor-pointer text-xs">
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                handleConfirmDelete();
                            }}
                            disabled={isDeleting}
                            className="h-9 cursor-pointer gap-1.5 bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                            {isDeleting ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineTrash className="size-4" />}
                            <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default ExpensePage;
