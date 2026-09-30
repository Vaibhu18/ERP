import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import {
    HiOutlineArrowPath,
    HiOutlineCalendarDays,
    HiOutlineChartBar,
    HiOutlineCheckBadge,
    HiOutlineChevronLeft,
    HiOutlineChevronRight,
    HiOutlineClipboardDocumentCheck,
    HiOutlineDocumentArrowDown,
    HiOutlineUsers,
    HiOutlineXCircle,
} from "react-icons/hi2";

import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import { Button } from "@/components/ui/button";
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
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { exportToExcel } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { attendanceService } from "../attendance.service";
import DailyAttendance from "../components/attendance/DailyAttendance";
import AttendanceRegister from "../components/attendance/AttendanceRegister";
import MarkDayDialog from "../components/attendance/MarkDayDialog";
import {
    MONTHS,
    STATUS,
    STATUS_ORDER,
    codeOf,
    isOff,
    formatDayLabel,
    getMonthDays,
    parseDateStr,
    summarize,
    toDateStr,
    todayDateStr,
    withDayStatus,
    workingDaysIn,
} from "../utils/attendance";

const BULK_CONCURRENCY = 4;

const lastDayOf = (year, monthIndex) => new Date(year, monthIndex + 1, 0).getDate();

const AttendancePage = () => {
    const isMobile = useIsMobile();
    const gridRef = useRef(null);
    const todayStr = useMemo(() => todayDateStr(), []);
    const today = parseDateStr(todayStr);

    // One selected date drives the month shown, the daily list and the KPIs
    const [selectedDate, setSelectedDate] = useState(todayStr);
    const [activeTab, setActiveTab] = useState("daily");
    const { year, monthIndex } = parseDateStr(selectedDate);
    const monthKey = `${year}-${monthIndex}`;
    const monthLabel = `${MONTHS[monthIndex]} ${year}`;
    const isCurrentMonth = year === today.year && monthIndex === today.monthIndex;

    const monthDays = useMemo(() => getMonthDays(year, monthIndex, todayStr), [year, monthIndex, todayStr]);
    const workingDays = workingDaysIn(monthDays);
    const startDate = monthDays[0].dateStr;
    const endDate = monthDays[monthDays.length - 1].dateStr;

    // Rows are tagged with their month so another month's data is never shown while loading
    const [monthData, setMonthData] = useState({ key: null, rows: [] });
    const employees = useMemo(() => (monthData.key === monthKey ? monthData.rows : []), [monthData, monthKey]);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const isLoading = monthData.key !== monthKey || isRefreshing;
    const [isExporting, setIsExporting] = useState(false);
    const [savingIds, setSavingIds] = useState(() => new Set());
    const [isBulkSaving, setIsBulkSaving] = useState(false);
    const [confirmBulk, setConfirmBulk] = useState(false);
    const [cellTarget, setCellTarget] = useState(null);

    // Fetch the visible month; state is only set in the promise callbacks ("loading" derives from monthData.key)
    const [reloadToken, setReloadToken] = useState(0);
    useEffect(() => {
        let cancelled = false;
        attendanceService
            .getAllAttendance({ startDate, endDate })
            .then((res) => {
                const rows = res?.data?.data?.attendance;
                if (!cancelled) setMonthData({ key: monthKey, rows: Array.isArray(rows) ? rows : [] });
            })
            .catch((err) => {
                if (cancelled) return;
                setMonthData({ key: monthKey, rows: [] });
                const { title, message } = errorFormatter(err);
                toast.error(title || "Could not load attendance", { description: message });
            })
            .finally(() => {
                if (!cancelled) setIsRefreshing(false);
            });
        return () => {
            cancelled = true;
        };
    }, [startDate, endDate, monthKey, reloadToken]);

    const handleRefresh = () => {
        setIsRefreshing(true);
        setReloadToken((n) => n + 1);
    };

    // ---- Navigation -------------------------------------------------------------------------

    const goToMonth = (delta) => {
        const target = new Date(year, monthIndex + delta, 1);
        const y = target.getFullYear();
        const m = target.getMonth();
        const isCurrent = y === today.year && m === today.monthIndex;
        setSelectedDate(isCurrent ? todayStr : toDateStr(y, m, lastDayOf(y, m)));
    };

    // ---- Marking ------------------------------------------------------------------------------

    const setSaving = (empId, saving) =>
        setSavingIds((prev) => {
            const next = new Set(prev);
            if (saving) next.add(empId);
            else next.delete(empId);
            return next;
        });

    /** Optimistic: shows the new status at once, reverts to `prevCode` if the API call fails. */
    const markStatus = useCallback(
        async (empId, dateStr, code, prevCode, { silent = false } = {}) => {
            const dayIndex = parseDateStr(dateStr).day - 1;
            const apply = (value) =>
                setMonthData((prev) => ({
                    ...prev,
                    rows: prev.rows.map((emp) => (emp._id === empId ? withDayStatus(emp, dayIndex, value) : emp)),
                }));

            apply(code);
            setSaving(empId, true);
            try {
                await attendanceService.markAttendance({ empId, date: dateStr, status: STATUS[code].api });
                return true;
            } catch (err) {
                apply(prevCode);
                if (!silent) {
                    const { title, message } = errorFormatter(err);
                    toast.error(title || "Could not update attendance", { description: message });
                }
                return false;
            } finally {
                setSaving(empId, false);
            }
        },
        [],
    );

    const selectedIndex = parseDateStr(selectedDate).day - 1;
    const notPresent = employees.filter((emp) => codeOf(emp.attendance?.[selectedIndex]) === "A");

    const handleMarkAllPresent = async () => {
        setConfirmBulk(false);
        setIsBulkSaving(true);
        const queue = [...notPresent];
        let saved = 0;
        let failed = 0;
        const worker = async () => {
            while (queue.length) {
                const emp = queue.shift();
                (await markStatus(emp._id, selectedDate, "FD", "A", { silent: true })) ? saved++ : failed++;
            }
        };
        await Promise.all(Array.from({ length: BULK_CONCURRENCY }, worker));
        setIsBulkSaving(false);

        if (failed === 0) {
            toast.success("Attendance marked", { description: `${saved} employee${saved === 1 ? "" : "s"} marked Full Day for ${formatDayLabel(selectedDate)}.` });
        } else {
            toast.error("Some entries were not saved", { description: `${saved} marked, ${failed} failed. Please try those again.` });
        }
    };

    const openCell = useCallback((target) => setCellTarget(target), []);

    // ---- KPIs (selected date + month to date) -----------------------------------------------

    const stats = useMemo(() => {
        let full = 0;
        let half = 0;
        let payable = 0;
        employees.forEach((emp) => {
            const code = codeOf(emp.attendance?.[selectedIndex]);
            if (code === "FD") full++;
            if (code === "HD") half++;
            payable += summarize(emp.attendance, monthDays).payableDays;
        });
        const staff = employees.length;
        const possible = staff * workingDays;
        return {
            staff,
            full,
            half,
            present: full + half,
            absent: staff - full - half,
            payable,
            // Sunday work can push this over 100%; cap it for display
            rate: possible > 0 ? Math.min(100, Math.round((payable / possible) * 100)) : 0,
        };
    }, [employees, selectedIndex, monthDays, workingDays]);

    const selectedIsSunday = monthDays[selectedIndex]?.isSunday;
    // Two KPI cards per row on phones: drop the icon tile there so the text has room
    const kpiClass = "max-sm:p-3.5 max-sm:[&>div:last-child]:hidden";

    const dayShort = selectedDate === todayStr ? "today" : formatDayLabel(selectedDate).replace(/^\w+, /, "").replace(/ \d{4}$/, "");

    // ---- Export -------------------------------------------------------------------------------

    const handleExport = async () => {
        const visible = gridRef.current?.getVisibleRows?.() ?? employees;
        if (visible.length === 0) {
            toast.error("No attendance records to export");
            return;
        }
        setIsExporting(true);
        try {
            const fileName = `Attendance_${MONTHS[monthIndex]}_${year}`;
            const columns = [
                { header: "#", key: "srNo", type: "index" },
                { header: "Employee Name", key: "name" },
                ...monthDays.map((d) => ({
                    header: `${d.day} ${d.dayName.slice(0, 2)}`,
                    key: `day_${d.day}`,
                    width: 6,
                    tone: (v) => (v === "FD" ? "success" : v === "HD" ? "warning" : v === "A" ? "danger" : undefined),
                })),
                { header: "Full Days", key: "fullDays", type: "integer", total: true },
                { header: "Half Days", key: "halfDays", type: "integer", total: true },
                { header: "Absent", key: "absent", type: "integer", total: true },
                { header: "Payable Days", key: "payableDays", type: "number", total: true },
            ];
            const rows = visible.map((emp, i) => {
                const row = { srNo: i + 1, name: emp.name || "-", ...summarize(emp.attendance, monthDays) };
                monthDays.forEach((d) => {
                    const value = emp.attendance?.[d.index];
                    row[`day_${d.day}`] = d.isFuture ? "" : isOff(d, value) ? "Off" : codeOf(value);
                });
                return row;
            });
            await exportToExcel({
                columns,
                data: rows,
                sheetName: monthLabel,
                fileName,
                title: `Attendance Register — ${monthLabel}`,
                filters: [
                    { label: "Month", value: monthLabel },
                    { label: "Legend", value: "FD = Full day, HD = Half day, A = Absent, Off = Sunday (blank = future date)" },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });
            toast.success("Excel file exported", { description: `Downloaded ${fileName}.xlsx` });
        } catch (err) {
            console.error("Attendance Excel export failed:", err);
            toast.error("Export failed", { description: "Unable to generate Excel file. Please try again." });
        } finally {
            setIsExporting(false);
        }
    };

    // ---- Render -------------------------------------------------------------------------------

    const monthSwitcher = (
        <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="flex flex-1 items-center justify-between rounded-lg border border-border bg-card p-1 shadow-2xs sm:flex-none">
                <button
                    type="button"
                    onClick={() => goToMonth(-1)}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Previous month"
                >
                    <HiOutlineChevronLeft className="size-4" />
                </button>
                <span className="min-w-32 px-2 text-center text-[13px] font-semibold text-foreground select-none">{monthLabel}</span>
                <button
                    type="button"
                    onClick={() => goToMonth(1)}
                    disabled={isCurrentMonth}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    aria-label="Next month"
                >
                    <HiOutlineChevronRight className="size-4" />
                </button>
            </div>
            <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedDate(todayStr)}
                disabled={selectedDate === todayStr}
                className="cursor-pointer"
            >
                Today
            </Button>
        </div>
    );

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Attendance"
                badge={monthLabel}
                description="Mark daily attendance and review the monthly register used for payroll."
                actions={monthSwitcher}
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={setActiveTab}
                        items={[
                            { value: "daily", label: "Daily marking", icon: HiOutlineClipboardDocumentCheck },
                            { value: "register", label: "Monthly register", icon: HiOutlineCalendarDays },
                        ]}
                    />
                }
            />

            <StatGrid className="grid-cols-2">
                <StatCard className={kpiClass} label="Active Staff" value={stats.staff} caption="On the register" icon={HiOutlineUsers} />
                <StatCard
                    className={kpiClass}
                    label={`Present ${dayShort}`}
                    value={stats.present}
                    caption={`${stats.full} full day · ${stats.half} half day`}
                    icon={HiOutlineCheckBadge}
                    tone="success"
                    highlight
                />
                <StatCard
                    className={kpiClass}
                    label={`Absent ${dayShort}`}
                    value={stats.absent}
                    caption={selectedIsSunday ? "Sunday · weekly off" : "Not marked present"}
                    icon={HiOutlineXCircle}
                    tone={selectedIsSunday ? "neutral" : "danger"}
                    highlight={!selectedIsSunday && stats.absent > 0}
                />
                <StatCard
                    className={kpiClass}
                    label="Month Attendance"
                    value={`${stats.rate}%`}
                    caption={`${stats.payable} / ${stats.staff * workingDays} working days`}
                    icon={HiOutlineChartBar}
                    tone="info"
                />
            </StatGrid>

            {activeTab === "daily" ? (
                <DailyAttendance
                    employees={employees}
                    selectedDate={selectedDate}
                    todayStr={todayStr}
                    onDateChange={setSelectedDate}
                    monthDays={monthDays}
                    monthLabel={MONTHS[monthIndex].slice(0, 3)}
                    onMark={(empId, dateStr, code) => {
                        const emp = employees.find((e) => e._id === empId);
                        markStatus(empId, dateStr, code, codeOf(emp?.attendance?.[parseDateStr(dateStr).day - 1]));
                    }}
                    savingIds={savingIds}
                    onMarkAllPresent={() => setConfirmBulk(true)}
                    isBulkSaving={isBulkSaving}
                    isLoading={isLoading}
                />
            ) : (
                <div className="space-y-3">
                    <AttendanceRegister
                        ref={gridRef}
                        employees={employees}
                        monthDays={monthDays}
                        onCellClick={openCell}
                        isMobile={isMobile}
                        isLoading={isLoading}
                        toolbarActions={
                            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                                <Button type="button" variant="outline" onClick={handleRefresh} disabled={isLoading} className="cursor-pointer">
                                    <HiOutlineArrowPath className={cn("size-4", isLoading && "animate-spin")} />
                                    <span>Refresh</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleExport}
                                    disabled={isExporting || employees.length === 0}
                                    className="cursor-pointer"
                                >
                                    {isExporting ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineDocumentArrowDown className="size-4" />}
                                    <span>Export Excel</span>
                                </Button>
                            </div>
                        }
                    />

                    <div className="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground shadow-2xs sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                            {STATUS_ORDER.map((code) => (
                                <span key={code} className="flex items-center gap-1.5">
                                    <span className={cn("flex h-5 w-6 items-center justify-center rounded text-[10px] font-bold ring-1", STATUS[code].chip)}>
                                        {code}
                                    </span>
                                    {STATUS[code].label}
                                </span>
                            ))}
                            <span className="flex items-center gap-1.5">
                                <span className="flex h-5 w-6 items-center justify-center">
                                    <span className="h-0.5 w-3 rounded-full bg-muted-foreground/40" />
                                </span>
                                Sunday off
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="flex h-5 w-6 items-center justify-center">
                                    <span className="size-1 rounded-full bg-muted-foreground/40" />
                                </span>
                                Future date
                            </span>
                        </div>
                        <span>Tap a day to change it. Payable = full days + ½ × half days.</span>
                    </div>
                </div>
            )}

            <MarkDayDialog
                target={cellTarget}
                onClose={() => setCellTarget(null)}
                onSelect={(code) => {
                    markStatus(cellTarget.empId, cellTarget.dateStr, code, cellTarget.code);
                    setCellTarget(null);
                }}
            />

            <AlertDialog open={confirmBulk} onOpenChange={setConfirmBulk}>
                <AlertDialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Mark {notPresent.length} employees present?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Everyone not yet marked present on {formatDayLabel(selectedDate, { weekday: "long" })} will be set to Full Day.
                            You can change individual entries afterwards.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleMarkAllPresent} className="cursor-pointer">
                            Mark Full Day
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AttendancePage;
