import { useMemo, useState } from "react";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineCheckCircle, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineMagnifyingGlass, HiOutlineUsers } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import StatusToggle from "./StatusToggle";
import { STATUS, codeOf, initials, parseDateStr, summarize, toDateStr } from "../../utils/attendance";

const FILTERS = [
    { value: "all", label: "All" },
    { value: "FD", label: "Full day" },
    { value: "HD", label: "Half day" },
    { value: "A", label: "Absent" },
];

const shiftDate = (dateStr, delta) => {
    const { year, monthIndex, day } = parseDateStr(dateStr);
    const date = new Date(year, monthIndex, day + delta);
    return toDateStr(date.getFullYear(), date.getMonth(), date.getDate());
};

/**
 * Day view: one row per employee with a Full / Half / Absent toggle for `selectedDate`.
 * Changes save immediately (optimistically) through `onMark`.
 */
const DailyAttendance = ({
    employees,
    selectedDate,
    todayStr,
    onDateChange,
    monthDays,
    monthLabel,
    onMark,
    savingIds,
    onMarkAllPresent,
    isBulkSaving,
    isLoading,
}) => {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");

    const dayIndex = parseDateStr(selectedDate).day - 1;
    const dateObj = new Date(`${selectedDate}T00:00:00`);
    const isSunday = dateObj.getDay() === 0;
    const weekday = dateObj.toLocaleDateString("en-IN", { weekday: "long" });
    const weekdayShort = dateObj.toLocaleDateString("en-IN", { weekday: "short" });
    const dateText = dateObj.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    const isToday = selectedDate === todayStr;

    const rows = useMemo(
        () =>
            employees.map((emp) => ({
                ...emp,
                code: codeOf(emp.attendance?.[dayIndex]),
                summary: summarize(emp.attendance, monthDays),
            })),
        [employees, dayIndex, monthDays],
    );

    const counts = useMemo(() => {
        const c = { all: rows.length, FD: 0, HD: 0, A: 0 };
        rows.forEach((row) => c[row.code]++);
        return c;
    }, [rows]);

    const visible = useMemo(() => {
        const term = search.trim().toLowerCase();
        return rows.filter(
            (row) => (filter === "all" || row.code === filter) && (!term || row.name?.toLowerCase().includes(term)),
        );
    }, [rows, filter, search]);

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
            {/* Toolbar */}
            <div className="space-y-3 border-b border-border p-3 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                        <div className="flex items-center rounded-lg border border-input bg-background p-0.5 shadow-xs dark:bg-input/30">
                            <button
                                type="button"
                                onClick={() => onDateChange(shiftDate(selectedDate, -1))}
                                className="flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                                aria-label="Previous day"
                            >
                                <HiOutlineChevronLeft className="size-4" />
                            </button>
                            <input
                                type="date"
                                value={selectedDate}
                                max={todayStr}
                                onChange={(e) => e.target.value && onDateChange(e.target.value > todayStr ? todayStr : e.target.value)}
                                className="h-8 w-[8.75rem] cursor-pointer bg-transparent px-1 text-center text-[13px] font-semibold text-foreground outline-none [color-scheme:light] dark:[color-scheme:dark]"
                                aria-label="Attendance date"
                            />
                            <button
                                type="button"
                                onClick={() => onDateChange(shiftDate(selectedDate, 1))}
                                disabled={isToday}
                                className="flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                                aria-label="Next day"
                            >
                                <HiOutlineChevronRight className="size-4" />
                            </button>
                        </div>
                        <div className="min-w-0 leading-tight">
                            <p className="truncate text-sm font-semibold text-foreground">
                                {isToday ? "Today" : weekday}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                                {isToday ? `${weekdayShort}, ${dateText}` : dateText}{isSunday ? " · weekly off" : ""}
                            </p>
                        </div>
                    </div>

                    <Button
                        type="button"
                        onClick={onMarkAllPresent}
                        disabled={isBulkSaving || isLoading || counts.A === 0}
                        className="w-full cursor-pointer sm:w-auto"
                    >
                        {isBulkSaving ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineCheckCircle className="size-4" />}
                        <span>{counts.A > 0 ? `Mark ${counts.A} remaining present` : "Everyone marked present"}</span>
                    </Button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div
                        role="tablist"
                        aria-label="Filter by status"
                        className="flex gap-1 overflow-x-auto rounded-lg bg-muted/50 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                        {FILTERS.map((f) => {
                            const selected = filter === f.value;
                            return (
                                <button
                                    key={f.value}
                                    type="button"
                                    role="tab"
                                    aria-selected={selected}
                                    onClick={() => setFilter(f.value)}
                                    className={cn(
                                        "flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                                        selected ? "bg-background text-foreground shadow-2xs dark:bg-input/60" : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    {f.value !== "all" && <span className={cn("size-1.5 rounded-full", STATUS[f.value].dot)} />}
                                    {f.label}
                                    <span className="tabular-nums text-muted-foreground">{counts[f.value]}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="relative sm:w-64">
                        <HiOutlineMagnifyingGlass className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search employee..."
                            className="h-9 pl-9 text-[13px]"
                            aria-label="Search employee"
                        />
                    </div>
                </div>
            </div>

            {/* Employee rows */}
            {isLoading && employees.length === 0 ? (
                <div className="divide-y divide-border">
                    {Array.from({ length: 5 }, (_, i) => (
                        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                            <Skeleton className="size-9 rounded-full" />
                            <div className="flex-1 space-y-1.5">
                                <Skeleton className="h-3.5 w-40" />
                                <Skeleton className="h-3 w-56" />
                            </div>
                            <Skeleton className="hidden h-9 w-60 sm:block" />
                        </div>
                    ))}
                </div>
            ) : visible.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
                    <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <HiOutlineUsers className="size-5" />
                    </span>
                    <p className="text-sm font-medium text-foreground">
                        {employees.length === 0 ? "No active employees" : "No employees match"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {employees.length === 0 ? "Add employees to start recording attendance." : "Try another filter or search term."}
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-border">
                    {visible.map((row) => {
                        const saving = savingIds.has(row._id);
                        return (
                            <li
                                key={row._id}
                                className="flex flex-col gap-2.5 px-3 py-3 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:gap-4 sm:px-4"
                            >
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <span
                                        className={cn(
                                            "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1",
                                            STATUS[row.code].chip,
                                        )}
                                        aria-hidden="true"
                                    >
                                        {initials(row.name)}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="flex items-center gap-2 truncate text-sm font-semibold text-foreground">
                                            <span className="truncate">{row.name}</span>
                                            {saving && <CgSpinner className="size-3.5 shrink-0 animate-spin text-muted-foreground" />}
                                        </p>
                                        <p className="truncate text-xs text-muted-foreground">
                                            {monthLabel}: <span className={STATUS.FD.text}>{row.summary.fullDays} full</span> ·{" "}
                                            <span className={STATUS.HD.text}>{row.summary.halfDays} half</span> ·{" "}
                                            <span className={STATUS.A.text}>{row.summary.absent} absent</span>
                                        </p>
                                    </div>
                                </div>
                                <StatusToggle
                                    value={row.code}
                                    onChange={(code) => onMark(row._id, selectedDate, code)}
                                    disabled={saving || isBulkSaving}
                                    label={`Attendance for ${row.name}`}
                                    className="w-full sm:w-64"
                                />
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
};

export default DailyAttendance;
