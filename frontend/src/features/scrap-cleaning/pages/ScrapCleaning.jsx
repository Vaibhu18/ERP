import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    HiOutlineArrowPath,
    HiOutlineBanknotes,
    HiOutlineChevronLeft,
    HiOutlineChevronRight,
    HiOutlineDocumentArrowDown,
    HiOutlineExclamationTriangle,
    HiOutlinePencilSquare,
    HiOutlinePlus,
    HiOutlineScale,
    HiOutlineTrash,
    HiOutlineUserGroup,
    HiOutlineArchiveBox,
    HiOutlineCheckCircle,
    HiOutlineClock,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import FilterBar, { FILTER_CONTROL, FilterSelect } from "@/components/page/FilterBar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { formatDateIN, formatINR } from "@/utils/format";
import { errorFormatter } from "@/utils/errorFormatter";
import { exportToExcel } from "@/utils/excelExport";
import { MONTHS_LIST, getYearOptions } from "@/utils/dateUtils";
import { formatMonthLabel } from "@/features/Employee/utils/salarySlip";

import { scrapCleaningService } from "../scrapCleaning.service";
import { TeamFormModal } from "../components/TeamFormModal";
import { WorkEntryModal } from "../components/WorkEntryModal";
import { TeamPaymentModal } from "../components/TeamPaymentModal";
import { BALANCE_TONE_CLASSES, describeBalance, formatKg, isEditLocked } from "../utils";

const EMPTY_LEDGER = { summary: { opening: 0, weight: 0, workAmount: 0, paidAmount: 0, closing: 0, averageRate: 0 }, entries: [], payments: [] };

const CENTER = "flex items-center justify-center text-center text-xs";
const HEADER_CENTER = "text-center flex items-center justify-center font-bold text-xs";
const money = (params) => (params.value === null || params.value === undefined || params.value === "" ? "" : formatINR(params.value));

const indexColumn = {
    headerName: "#",
    field: "index",
    valueGetter: (params) => (params.node ? `${params.node.rowIndex + 1}.` : ""),
    width: 55,
    minWidth: 50,
    maxWidth: 65,
    sortable: false,
    filter: false,
    cellClass: "font-mono font-semibold text-muted-foreground text-xs flex items-center justify-center",
    headerClass: HEADER_CENTER,
};

const BalanceText = ({ value, className }) => {
    const b = describeBalance(value);
    return <span className={cn("font-bold tabular-nums", BALANCE_TONE_CLASSES[b.tone], className)}>{b.text}</span>;
};

const RowActions = ({ record, label, onEdit, onDelete }) => {
    const locked = isEditLocked(record);
    const lockTitle = `Locked: ${label}s can be changed only within 2 days of creation`;
    return (
        <div className="flex h-full items-center gap-1">
            <button
                type="button"
                onClick={() => onEdit(record)}
                disabled={locked}
                title={locked ? lockTitle : `Edit ${label}`}
                className="cursor-pointer rounded-md p-1.5 text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-35"
            >
                <HiOutlinePencilSquare className="size-4" />
            </button>
            <button
                type="button"
                onClick={() => onDelete(record)}
                disabled={locked}
                title={locked ? lockTitle : `Delete ${label}`}
                className="cursor-pointer rounded-md p-1.5 text-red-600 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-35 dark:text-red-400"
            >
                <HiOutlineTrash className="size-4" />
            </button>
        </div>
    );
};

const DELETE_COPY = {
    entry: {
        title: "Delete cleaning entry?",
        body: (r) => `${formatKg(r.weight)} × ${formatINR(r.rate)} = ${formatINR(r.totalAmount)} on ${formatDateIN(r.date)} will be removed from ${r.teamId?.name || "the team"}'s dues.`,
    },
    payment: {
        title: "Delete team payment?",
        body: (r) => `${formatINR(r.amount)} paid to ${r.teamId?.name || "the team"} on ${formatDateIN(r.date)} will be returned to the account, its transaction removed, and the amount added back to the team's dues.`,
    },
    team: {
        title: "Delete cleaning team?",
        body: (r) => `Team "${r.name}" will be deleted. Teams with work entries or payments cannot be deleted; deactivate them instead.`,
    },
};

export const ScrapCleaningPage = () => {
    const today = useMemo(() => new Date(), []);
    const currentYear = String(today.getFullYear());
    const currentMonthIndex = String(today.getMonth());

    const [activeTab, setActiveTab] = useState("statement");
    const [teamFilter, setTeamFilter] = useState("ALL");
    const [selectedYear, setSelectedYear] = useState(currentYear);
    const [selectedMonthIndex, setSelectedMonthIndex] = useState(currentMonthIndex);

    const [teams, setTeams] = useState([]);
    const [ledger, setLedger] = useState(EMPTY_LEDGER);
    const [reloadToken, setReloadToken] = useState(0);
    const [loadedKey, setLoadedKey] = useState(null);
    const [hasLoadedTeams, setHasLoadedTeams] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    const [teamModal, setTeamModal] = useState({ open: false, team: null });
    const [entryModal, setEntryModal] = useState({ open: false, entry: null });
    const [paymentModal, setPaymentModal] = useState({ open: false, payment: null, teamId: null });
    const [deleteTarget, setDeleteTarget] = useState(null); // { kind, record }
    const [isDeleting, setIsDeleting] = useState(false);

    const gridRef = useRef(null);

    const month = useMemo(
        () => `${selectedYear}-${String(Number(selectedMonthIndex) + 1).padStart(2, "0")}`,
        [selectedYear, selectedMonthIndex],
    );
    const selectedTeam = teamFilter === "ALL" ? null : teams.find((t) => t._id === teamFilter) || null;
    const activeTeams = useMemo(() => teams.filter((t) => t.isActive), [teams]);
    const defaultTeamId = selectedTeam?.isActive ? selectedTeam._id : activeTeams.length === 1 ? activeTeams[0]._id : undefined;

    // Loading = the latest request (month, team, manual reload) has not finished yet
    const requestKey = `${month}|${teamFilter}|${reloadToken}`;
    const isLoading = loadedKey !== requestKey;
    const loadData = useCallback(() => setReloadToken((n) => n + 1), []);

    useEffect(() => {
        let cancelled = false;
        const key = `${month}|${teamFilter}|${reloadToken}`;
        Promise.all([
            scrapCleaningService.getTeams(),
            scrapCleaningService.getLedger({ month, ...(teamFilter !== "ALL" ? { teamId: teamFilter } : {}) }),
        ])
            .then(([teamsRes, ledgerRes]) => {
                if (cancelled) return;
                setTeams(teamsRes?.data?.data?.teams || []);
                setLedger(ledgerRes?.data?.data || EMPTY_LEDGER);
                setHasLoadedTeams(true);
            })
            .catch((err) => {
                if (cancelled) return;
                const { title, message } = errorFormatter(err);
                toast.error(title || "Failed to load scrap cleaning", { description: message });
            })
            .finally(() => {
                if (!cancelled) setLoadedKey(key);
            });
        return () => {
            cancelled = true;
        };
    }, [month, teamFilter, reloadToken]);

    const handleStepMonth = (direction) => {
        let y = Number(selectedYear);
        let m = Number(selectedMonthIndex) + direction;
        if (m < 0) {
            m = 11;
            y -= 1;
        } else if (m > 11) {
            m = 0;
            y += 1;
        }
        setSelectedYear(String(y));
        setSelectedMonthIndex(String(m));
    };

    // ---------------------------- Statement (running balance) ----------------------------
    const statementRows = useMemo(() => {
        const { summary, entries, payments } = ledger;
        const lines = [
            ...entries.map((e) => ({ kind: "work", record: e, date: e.date, createdAt: e.createdAt })),
            ...payments.map((p) => ({ kind: "payment", record: p, date: p.date, createdAt: p.createdAt })),
        ].sort((a, b) => new Date(a.date) - new Date(b.date) || new Date(a.createdAt) - new Date(b.createdAt));

        let running = Number(summary.opening || 0);
        const rows = [
            {
                id: "opening",
                kind: "opening",
                date: `${month}-01`,
                particulars: "Opening balance (brought forward)",
                balance: running,
            },
        ];
        for (const line of lines) {
            const r = line.record;
            if (line.kind === "work") {
                running += Number(r.totalAmount || 0);
                rows.push({
                    id: r._id,
                    kind: "work",
                    date: r.date,
                    team: r.teamId?.name || "",
                    particulars: `Cleaned ${formatKg(r.weight)} @ ${formatINR(r.rate)}/kg${r.remark ? ` • ${r.remark}` : ""}`,
                    weight: r.weight,
                    rate: r.rate,
                    work: r.totalAmount,
                    paid: null,
                    balance: running,
                });
            } else {
                running -= Number(r.amount || 0);
                rows.push({
                    id: r._id,
                    kind: "payment",
                    date: r.date,
                    team: r.teamId?.name || "",
                    particulars: `Paid (${r.paymentMode}) • received by ${r.receivedBy?.name || r.receivedByName || "—"}${r.remark ? ` • ${r.remark}` : ""}`,
                    work: null,
                    paid: r.amount,
                    balance: running,
                });
            }
        }
        return rows;
    }, [ledger, month]);

    // ---------------------------- Actions ----------------------------
    const openEditEntry = useCallback((entry) => setEntryModal({ open: true, entry }), []);
    const openEditPayment = useCallback((payment) => setPaymentModal({ open: true, payment, teamId: null }), []);
    const openPayTeam = useCallback((teamId) => setPaymentModal({ open: true, payment: null, teamId }), []);
    const openEditTeam = useCallback((team) => setTeamModal({ open: true, team }), []);

    const handleToggleTeam = useCallback(
        async (team) => {
            try {
                await scrapCleaningService.toggleTeamStatus(team._id);
                toast.success(team.isActive ? "Team deactivated" : "Team activated", { description: team.name });
                loadData();
            } catch (err) {
                const { title, message } = errorFormatter(err);
                toast.error(title || "Could not change team status", { description: message });
            }
        },
        [loadData],
    );

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        const { kind, record } = deleteTarget;
        setIsDeleting(true);
        try {
            if (kind === "entry") await scrapCleaningService.deleteEntry(record._id);
            else if (kind === "payment") await scrapCleaningService.deletePayment(record._id);
            else {
                await scrapCleaningService.deleteTeam(record._id);
                if (teamFilter === record._id) setTeamFilter("ALL");
            }
            toast.success(kind === "entry" ? "Entry deleted" : kind === "payment" ? "Payment deleted" : "Team deleted");
            setDeleteTarget(null);
            loadData();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Delete failed", { description: message });
        } finally {
            setIsDeleting(false);
        }
    };

    // ---------------------------- Columns ----------------------------
    const showTeamColumn = teamFilter === "ALL";

    const statementColumns = useMemo(
        () => [
            {
                headerName: "Date",
                field: "date",
                width: 120,
                minWidth: 110,
                sortable: false,
                cellClass: "text-xs flex items-center",
                valueFormatter: (p) => formatDateIN(p.value),
            },
            ...(showTeamColumn
                ? [{ headerName: "Team", field: "team", width: 140, minWidth: 120, sortable: false, cellClass: "text-xs font-semibold flex items-center" }]
                : []),
            {
                headerName: "Particulars",
                field: "particulars",
                flex: 2,
                minWidth: 260,
                sortable: false,
                cellClass: (p) => cn("text-xs flex items-center truncate", p.data?.kind === "opening" && "font-semibold text-muted-foreground italic"),
            },
            {
                headerName: "Work (₹)",
                field: "work",
                width: 130,
                minWidth: 110,
                sortable: false,
                cellClass: `${CENTER} font-semibold text-amber-600 dark:text-amber-400`,
                headerClass: HEADER_CENTER,
                valueFormatter: money,
            },
            {
                headerName: "Paid (₹)",
                field: "paid",
                width: 130,
                minWidth: 110,
                sortable: false,
                cellClass: `${CENTER} font-semibold text-emerald-600 dark:text-emerald-400`,
                headerClass: HEADER_CENTER,
                valueFormatter: money,
            },
            {
                headerName: "Balance",
                field: "balance",
                width: 180,
                minWidth: 160,
                sortable: false,
                cellClass: CENTER,
                headerClass: HEADER_CENTER,
                cellRenderer: (p) => <BalanceText value={p.value} className="text-xs" />,
            },
        ],
        [showTeamColumn],
    );

    const entryColumns = useMemo(
        () => [
            indexColumn,
            {
                headerName: "Actions",
                field: "actions",
                width: 95,
                minWidth: 90,
                sortable: false,
                filter: false,
                cellRenderer: (p) =>
                    p.data ? <RowActions record={p.data} label="entry" onEdit={openEditEntry} onDelete={(r) => setDeleteTarget({ kind: "entry", record: r })} /> : null,
            },
            { headerName: "Date", field: "date", width: 125, minWidth: 110, cellClass: "text-xs flex items-center", valueFormatter: (p) => formatDateIN(p.value) },
            { headerName: "Team", field: "teamId.name", flex: 1, minWidth: 140, cellClass: "text-xs font-semibold flex items-center" },
            {
                headerName: "Weight",
                field: "weight",
                width: 120,
                minWidth: 100,
                cellClass: `${CENTER} font-semibold`,
                headerClass: HEADER_CENTER,
                valueFormatter: (p) => formatKg(p.value),
            },
            { headerName: "Rate / kg", field: "rate", width: 115, minWidth: 100, cellClass: CENTER, headerClass: HEADER_CENTER, valueFormatter: money },
            {
                headerName: "Amount",
                field: "totalAmount",
                width: 135,
                minWidth: 115,
                cellClass: `${CENTER} font-bold text-amber-600 dark:text-amber-400`,
                headerClass: HEADER_CENTER,
                valueFormatter: money,
            },
            { headerName: "Remark", field: "remark", flex: 1, minWidth: 150, cellClass: "text-xs text-muted-foreground flex items-center truncate" },
            { headerName: "Added By", field: "createdBy.name", width: 130, minWidth: 110, cellClass: "text-xs flex items-center" },
        ],
        [openEditEntry],
    );

    const paymentColumns = useMemo(
        () => [
            indexColumn,
            {
                headerName: "Actions",
                field: "actions",
                width: 95,
                minWidth: 90,
                sortable: false,
                filter: false,
                cellRenderer: (p) =>
                    p.data ? (
                        <RowActions record={p.data} label="payment" onEdit={openEditPayment} onDelete={(r) => setDeleteTarget({ kind: "payment", record: r })} />
                    ) : null,
            },
            { headerName: "Date", field: "date", width: 125, minWidth: 110, cellClass: "text-xs flex items-center", valueFormatter: (p) => formatDateIN(p.value) },
            { headerName: "Team", field: "teamId.name", flex: 1, minWidth: 140, cellClass: "text-xs font-semibold flex items-center" },
            {
                headerName: "Amount",
                field: "amount",
                width: 135,
                minWidth: 115,
                cellClass: `${CENTER} font-bold text-emerald-600 dark:text-emerald-400`,
                headerClass: HEADER_CENTER,
                valueFormatter: money,
            },
            {
                headerName: "Mode",
                field: "paymentMode",
                width: 105,
                minWidth: 95,
                cellClass: CENTER,
                headerClass: HEADER_CENTER,
                cellRenderer: (p) => (
                    <span className="inline-block rounded-md border border-border/80 bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{p.value}</span>
                ),
            },
            {
                headerName: "Received By",
                field: "receivedBy.name",
                flex: 1,
                minWidth: 150,
                cellClass: "text-xs font-semibold flex items-center",
                valueGetter: (p) => p.data?.receivedBy?.name || p.data?.receivedByName || "",
            },
            { headerName: "Remark", field: "remark", flex: 1, minWidth: 140, cellClass: "text-xs text-muted-foreground flex items-center truncate" },
            { headerName: "Paid By", field: "createdBy.name", width: 125, minWidth: 110, cellClass: "text-xs flex items-center" },
        ],
        [openEditPayment],
    );

    const teamColumns = useMemo(
        () => [
            indexColumn,
            {
                headerName: "Actions",
                field: "actions",
                width: 150,
                minWidth: 140,
                sortable: false,
                filter: false,
                cellRenderer: (p) => {
                    const team = p.data;
                    if (!team) return null;
                    return (
                        <div className="flex h-full items-center gap-1">
                            <button
                                type="button"
                                onClick={() => openPayTeam(team._id)}
                                disabled={!team.isActive}
                                title={team.isActive ? "Pay this team" : "Activate the team to pay it"}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground shadow-2xs hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <HiOutlineBanknotes className="size-3.5" />
                                Pay
                            </button>
                            <button type="button" onClick={() => openEditTeam(team)} title="Edit team" className="cursor-pointer rounded-md p-1.5 text-primary hover:bg-primary/10">
                                <HiOutlinePencilSquare className="size-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: "team", record: team })}
                                title="Delete team"
                                className="cursor-pointer rounded-md p-1.5 text-red-600 hover:bg-red-500/10 dark:text-red-400"
                            >
                                <HiOutlineTrash className="size-4" />
                            </button>
                        </div>
                    );
                },
            },
            {
                headerName: "Team",
                field: "name",
                minWidth: 170,
                flex: 1,
                cellRenderer: (p) => (
                    <div className="flex h-full flex-col justify-center py-1 leading-tight">
                        <span className="text-xs font-bold text-foreground">{p.data?.name}</span>
                        <span className="mt-0.5 text-[11px] text-muted-foreground">
                            {p.data?.members?.length || 0} cleaner{p.data?.members?.length === 1 ? "" : "s"}
                        </span>
                    </div>
                ),
            },
            {
                headerName: "Status",
                field: "isActive",
                width: 120,
                minWidth: 110,
                filter: false,
                cellClass: CENTER,
                headerClass: HEADER_CENTER,
                valueGetter: (p) => (p.data?.isActive ? "Active" : "Inactive"),
                cellRenderer: (p) => {
                    const team = p.data;
                    if (!team) return null;
                    return (
                        <button
                            type="button"
                            onClick={() => handleToggleTeam(team)}
                            title={`Click to mark as ${team.isActive ? "Inactive" : "Active"}`}
                            className={cn(
                                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all select-none active:scale-95",
                                team.isActive
                                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400"
                                    : "border-red-500/25 bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400",
                            )}
                        >
                            {team.isActive ? "Active" : "Inactive"}
                        </button>
                    );
                },
            },
            {
                headerName: "Members",
                field: "members",
                flex: 1.6,
                minWidth: 220,
                cellClass: "text-xs flex items-center truncate",
                valueGetter: (p) => (p.data?.members || []).map((m) => m.name).join(", "),
            },
            { headerName: "Cleaned", field: "weight", width: 120, minWidth: 100, cellClass: CENTER, headerClass: HEADER_CENTER, valueFormatter: (p) => formatKg(p.value) },
            { headerName: "Total Work", field: "workAmount", width: 130, minWidth: 110, cellClass: CENTER, headerClass: HEADER_CENTER, valueFormatter: money },
            { headerName: "Total Paid", field: "paidAmount", width: 130, minWidth: 110, cellClass: CENTER, headerClass: HEADER_CENTER, valueFormatter: money },
            {
                headerName: "Balance",
                field: "balance",
                width: 180,
                minWidth: 160,
                cellClass: CENTER,
                headerClass: HEADER_CENTER,
                cellRenderer: (p) => <BalanceText value={p.value} className="text-xs" />,
            },
        ],
        [openPayTeam, openEditTeam, handleToggleTeam],
    );

    const TAB_CONFIG = {
        statement: { rows: statementRows, columns: statementColumns, search: "Search statement...", empty: "No work or payments this month." },
        entries: { rows: ledger.entries, columns: entryColumns, search: "Search entries by team, remark...", empty: "No cleaning entries this month." },
        payments: { rows: ledger.payments, columns: paymentColumns, search: "Search payments by team, receiver...", empty: "No payments this month." },
        teams: { rows: teams, columns: teamColumns, search: "Search teams or members...", empty: "No cleaning teams yet. Create one to get started." },
    };
    const tab = TAB_CONFIG[activeTab];

    // ---------------------------- Export ----------------------------
    const handleExport = async () => {
        const rows = gridRef.current?.getVisibleRows?.() ?? tab.rows;
        if (!rows.length) {
            toast.error("Nothing to export");
            return;
        }
        const index = { header: "#", key: "index", type: "index", formatter: (_, __, i) => i + 1 };
        const teamLabel = selectedTeam?.name || "All teams";
        const filters = [
            { label: "Month", value: formatMonthLabel(month) },
            { label: "Team", value: teamLabel },
        ];
        const configs = {
            statement: {
                columns: [
                    { header: "Date", key: "date", type: "date" },
                    { header: "Team", key: "team" },
                    { header: "Particulars", key: "particulars" },
                    { header: "Work (Rs.)", key: "work", type: "currency", total: true },
                    { header: "Paid (Rs.)", key: "paid", type: "currency", total: true },
                    { header: "Balance", key: "balance", formatter: (v) => describeBalance(v).text.replace("₹", "Rs.") },
                ],
                data: rows,
                name: "Statement",
            },
            entries: {
                columns: [
                    index,
                    { header: "Date", key: "date", type: "date" },
                    { header: "Team", key: "team" },
                    { header: "Weight (kg)", key: "weight", type: "number", total: true },
                    { header: "Rate / kg (Rs.)", key: "rate", type: "currency" },
                    { header: "Amount (Rs.)", key: "totalAmount", type: "currency", total: true },
                    { header: "Remark", key: "remark" },
                ],
                data: rows.map((r) => ({ ...r, team: r.teamId?.name || "" })),
                name: "Cleaning Entries",
            },
            payments: {
                columns: [
                    index,
                    { header: "Date", key: "date", type: "date" },
                    { header: "Team", key: "team" },
                    { header: "Amount (Rs.)", key: "amount", type: "currency", total: true },
                    { header: "Mode", key: "paymentMode" },
                    { header: "Received By", key: "receiver" },
                    { header: "Remark", key: "remark" },
                ],
                data: rows.map((r) => ({ ...r, team: r.teamId?.name || "", receiver: r.receivedBy?.name || r.receivedByName || "" })),
                name: "Team Payments",
            },
            teams: {
                columns: [
                    index,
                    { header: "Team", key: "name" },
                    { header: "Members", key: "memberNames" },
                    { header: "Cleaned (kg)", key: "weight", type: "number", total: true },
                    { header: "Total Work (Rs.)", key: "workAmount", type: "currency", total: true },
                    { header: "Total Paid (Rs.)", key: "paidAmount", type: "currency", total: true },
                    { header: "Balance", key: "balance", formatter: (v) => describeBalance(v).text.replace("₹", "Rs.") },
                    { header: "Status", key: "status" },
                ],
                data: rows.map((t) => ({ ...t, memberNames: (t.members || []).map((m) => m.name).join(", "), status: t.isActive ? "Active" : "Inactive" })),
                name: "Cleaning Teams",
            },
        };
        const cfg = configs[activeTab];
        setIsExporting(true);
        try {
            await exportToExcel({
                data: cfg.data,
                columns: cfg.columns,
                fileName: `Scrap_Cleaning_${cfg.name.replace(/\s+/g, "_")}_${month}`,
                sheetName: cfg.name,
                title: `Scrap Cleaning — ${cfg.name}`,
                filters: activeTab === "teams" ? [] : filters,
            });
            toast.success("Excel file exported");
        } catch (err) {
            toast.error("Export failed", { description: err?.message || "Could not export data." });
        } finally {
            setIsExporting(false);
        }
    };

    // ---------------------------- Render ----------------------------
    const { summary } = ledger;
    const opening = describeBalance(summary.opening);
    const closing = describeBalance(summary.closing);
    const isCurrentMonth = selectedYear === currentYear && selectedMonthIndex === currentMonthIndex;
    const yearOptions = useMemo(() => getYearOptions(), []);
    const noActiveTeam = activeTeams.length === 0;

    const headerActions = (
        <>
            <Button type="button" variant="outline" onClick={() => setTeamModal({ open: true, team: null })} className="h-9 cursor-pointer gap-1.5 text-[13px]">
                <HiOutlineUserGroup className="size-4" />
                New Team
            </Button>
            <Button
                type="button"
                variant="outline"
                onClick={() => setEntryModal({ open: true, entry: null })}
                disabled={noActiveTeam}
                title={noActiveTeam ? "Create a cleaning team first" : undefined}
                className="h-9 cursor-pointer gap-1.5 text-[13px]"
            >
                <HiOutlinePlus className="size-4" />
                Add Entry
            </Button>
            <Button
                type="button"
                onClick={() => openPayTeam(defaultTeamId || null)}
                disabled={noActiveTeam}
                title={noActiveTeam ? "Create a cleaning team first" : undefined}
                className="h-9 cursor-pointer gap-1.5 text-[13px]"
            >
                <HiOutlineBanknotes className="size-4" />
                Pay Team
            </Button>
        </>
    );

    const toolbarActions = (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadData}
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
                disabled={isExporting || tab.rows.length === 0}
                className="h-9 cursor-pointer justify-center gap-1.5 rounded-lg border-border/80 px-3 text-xs font-semibold shadow-xs"
            >
                {isExporting ? <CgSpinner className="size-4 animate-spin text-primary" /> : <HiOutlineDocumentArrowDown className="size-4 text-primary" />}
                <span>Export Excel</span>
            </Button>
        </div>
    );

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Scrap Cleaning"
                badge={formatMonthLabel(month)}
                description="Record scrap cleaned by teams (kg × rate), track what each team is owed, and pay them any time."
                actions={headerActions}
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={setActiveTab}
                        items={[
                            { value: "statement", label: "Statement" },
                            { value: "entries", label: "Cleaning Entries", count: ledger.entries.length },
                            { value: "payments", label: "Payments", count: ledger.payments.length },
                            { value: "teams", label: "Teams", count: teams.length },
                        ]}
                    />
                }
            />

            {hasLoadedTeams && teams.length === 0 && (
                <div className="flex flex-col gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="text-sm font-semibold text-foreground">Create your first cleaning team</p>
                        <p className="text-xs text-muted-foreground">
                            Group employees of type Cleaner into a team. Work entries and payments are recorded against the team.
                        </p>
                    </div>
                    <Button type="button" onClick={() => setTeamModal({ open: true, team: null })} className="h-9 cursor-pointer gap-1.5 text-[13px]">
                        <HiOutlineUserGroup className="size-4" />
                        New Team
                    </Button>
                </div>
            )}

            <StatGrid columns={5}>
                <StatCard
                    label="Opening Balance"
                    value={opening.label === "Settled" ? formatINR(0, 0) : formatINR(opening.amount, 0)}
                    caption={opening.label === "Settled" ? "Nothing carried forward" : `${opening.label} from earlier months`}
                    icon={HiOutlineArchiveBox}
                    tone="neutral"
                />
                <StatCard
                    label="Cleaned"
                    value={formatKg(summary.weight)}
                    caption={`${ledger.entries.length} entries${summary.averageRate ? ` • avg ${formatINR(summary.averageRate)}/kg` : ""}`}
                    icon={HiOutlineScale}
                    tone="brand"
                />
                <StatCard
                    label="Work Value"
                    value={formatINR(summary.workAmount, 0)}
                    caption="Earned by the team this month"
                    icon={HiOutlineClock}
                    tone="warning"
                    highlight
                />
                <StatCard
                    label="Paid"
                    value={formatINR(summary.paidAmount, 0)}
                    caption={`${ledger.payments.length} payment${ledger.payments.length === 1 ? "" : "s"} this month`}
                    icon={HiOutlineCheckCircle}
                    tone="success"
                    highlight
                />
                <StatCard
                    label={closing.label === "Advance" ? "Advance Given" : "Balance Payable"}
                    value={formatINR(closing.amount, 0)}
                    caption={closing.label === "Advance" ? "Paid ahead, adjusts against next work" : closing.label === "Payable" ? "Due to the team at month end" : "Fully settled"}
                    icon={HiOutlineBanknotes}
                    tone={closing.tone}
                    highlight
                    onClick={closing.label === "Payable" && (selectedTeam?.isActive || activeTeams.length === 1) ? () => openPayTeam(defaultTeamId) : undefined}
                    title="Pay this team"
                />
            </StatGrid>

            {activeTab !== "teams" && (
                <FilterBar>
                    <FilterSelect
                        label="Team"
                        value={teamFilter}
                        onChange={setTeamFilter}
                        options={[{ value: "ALL", label: "All teams" }, ...teams.map((t) => ({ value: t._id, label: t.isActive ? t.name : `${t.name} (inactive)` }))]}
                    />
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleStepMonth(-1)}
                        aria-label="Previous month"
                        className={cn(FILTER_CONTROL, "w-9 cursor-pointer px-0")}
                    >
                        <HiOutlineChevronLeft className="size-4" />
                    </Button>
                    <Select value={selectedMonthIndex} onValueChange={setSelectedMonthIndex}>
                        <SelectTrigger aria-label="Month" className={cn(FILTER_CONTROL, "min-w-32")}>
                            <SelectValue placeholder="Month" />
                        </SelectTrigger>
                        <SelectContent className="max-h-56 rounded-xl">
                            {MONTHS_LIST.map((m) => (
                                <SelectItem key={m.value} value={m.value} className="cursor-pointer text-[13px]">
                                    {m.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Select value={selectedYear} onValueChange={setSelectedYear}>
                        <SelectTrigger aria-label="Year" className={cn(FILTER_CONTROL, "min-w-24")}>
                            <SelectValue placeholder="Year" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                            {yearOptions.map((y) => (
                                <SelectItem key={y.value} value={y.value} className="cursor-pointer text-[13px]">
                                    {y.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleStepMonth(1)}
                        aria-label="Next month"
                        className={cn(FILTER_CONTROL, "w-9 cursor-pointer px-0")}
                    >
                        <HiOutlineChevronRight className="size-4" />
                    </Button>
                    {!isCurrentMonth && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                setSelectedYear(currentYear);
                                setSelectedMonthIndex(currentMonthIndex);
                            }}
                            className="h-9 cursor-pointer text-[13px]"
                        >
                            Back to current month
                        </Button>
                    )}
                </FilterBar>
            )}

            <AgGridTable
                key={activeTab}
                ref={gridRef}
                rowData={tab.rows}
                columnDefs={tab.columns}
                getRowId={(p) => String(p.data.id || p.data._id)}
                isLoading={isLoading}
                enableSearch
                searchPlaceholder={tab.search}
                enableExport={false}
                height="calc(100vh - 380px)"
                noRowsMessage={tab.empty}
                toolbarActions={toolbarActions}
            />

            <TeamFormModal
                isOpen={teamModal.open}
                team={teamModal.team}
                teams={teams}
                onClose={() => setTeamModal({ open: false, team: null })}
                onSaved={loadData}
            />
            <WorkEntryModal
                isOpen={entryModal.open}
                entry={entryModal.entry}
                teams={teams}
                defaultTeamId={defaultTeamId}
                onClose={() => setEntryModal({ open: false, entry: null })}
                onSaved={loadData}
            />
            <TeamPaymentModal
                isOpen={paymentModal.open}
                payment={paymentModal.payment}
                teams={teams}
                defaultTeamId={paymentModal.teamId || defaultTeamId}
                onClose={() => setPaymentModal({ open: false, payment: null, teamId: null })}
                onSaved={loadData}
            />

            <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent className="border border-border bg-card">
                    <AlertDialogHeader>
                        <div className="flex items-center gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/10 dark:text-red-400">
                                <HiOutlineExclamationTriangle className="size-5" />
                            </div>
                            <AlertDialogTitle className="font-bold text-foreground">{deleteTarget && DELETE_COPY[deleteTarget.kind].title}</AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="pt-1 text-xs text-muted-foreground">
                            {deleteTarget && DELETE_COPY[deleteTarget.kind].body(deleteTarget.record)}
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

export default ScrapCleaningPage;
