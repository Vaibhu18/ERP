import { forwardRef, useMemo } from "react";
import AgGridTable from "@/components/reusables/AgGridTable";
import { cn } from "@/lib/utils";
import { STATUS, codeOf, isOff, summarize } from "../../utils/attendance";

const DayHeader = ({ day }) => (
    <div className="pointer-events-none flex w-full flex-col items-center justify-center gap-0.5 leading-none select-none">
        <span
            className={cn(
                "flex size-6 items-center justify-center rounded-full text-[12px] font-bold tabular-nums",
                day.isToday ? "bg-primary text-primary-foreground" : day.isSunday ? "text-rose-500" : "text-foreground",
            )}
        >
            {day.day}
        </span>
        <span className={cn("text-[9.5px] font-semibold tracking-wide uppercase", day.isSunday ? "text-rose-500/80" : "text-muted-foreground")}>
            {day.dayName.slice(0, 2)}
        </span>
    </div>
);

const DayCell = ({ value, day }) => {
    if (day.isFuture) {
        return (
            <div className="flex h-full items-center justify-center" title="Future date">
                <span className="size-1 rounded-full bg-muted-foreground/25" />
            </div>
        );
    }
    if (isOff(day, value)) {
        return (
            <div className="flex h-full items-center justify-center" title="Sunday · weekly off">
                <span className="h-0.5 w-3 rounded-full bg-muted-foreground/30" />
            </div>
        );
    }
    const status = STATUS[codeOf(value)];
    return (
        <div className="flex h-full items-center justify-center">
            <span
                className={cn(
                    "flex h-6 w-7 items-center justify-center rounded-md text-[10.5px] font-bold ring-1 transition-transform group-hover/cell:scale-110",
                    status.chip,
                )}
            >
                {status.code}
            </span>
        </div>
    );
};

const summaryCol = (headerName, field, tone, extra = {}) => ({
    headerName,
    field,
    width: 66,
    minWidth: 58,
    sortable: true,
    resizable: false,
    headerClass: cn("ag-header-center text-xs font-bold", tone),
    cellClass: cn("text-center justify-center font-bold tabular-nums", tone),
    ...extra,
});

/** Month matrix: one row per employee, one column per day, totals on the right. */
const AttendanceRegister = forwardRef(({ employees, monthDays, onCellClick, isMobile, isLoading, toolbarActions }, ref) => {
    const rowData = useMemo(
        () =>
            employees.map((emp) => {
                const summary = summarize(emp.attendance, monthDays);
                const row = {
                    _id: emp._id,
                    name: emp.name || "-",
                    attendance: emp.attendance,
                    fullDay: summary.fullDays,
                    halfDays: summary.halfDays,
                    absent: summary.absent,
                    totalPresent: summary.payableDays,
                };
                monthDays.forEach((d) => {
                    row[`day_${d.day}`] = emp.attendance?.[d.index];
                });
                return row;
            }),
        [employees, monthDays],
    );

    const columnDefs = useMemo(() => {
        const cols = [];
        if (!isMobile) {
            cols.push({
                headerName: "#",
                valueGetter: (p) => (p.node ? p.node.rowIndex + 1 : ""),
                width: 48,
                pinned: "left",
                sortable: false,
                resizable: false,
                headerClass: "ag-header-center",
                cellClass: "text-center justify-center text-xs text-muted-foreground tabular-nums",
            });
        }
        cols.push({
            headerName: "Employee",
            field: "name",
            width: isMobile ? 128 : 200,
            pinned: "left",
            sortable: true,
            resizable: !isMobile,
            cellClass: "font-semibold text-foreground truncate",
        });

        monthDays.forEach((d) => {
            cols.push({
                field: `day_${d.day}`,
                headerComponent: () => <DayHeader day={d} />,
                headerTooltip: d.isFuture ? `${d.dayName} ${d.day} (future)` : `${d.dayName} ${d.day}: click a cell to mark`,
                width: 46,
                sortable: false,
                resizable: false,
                headerClass: cn("!px-0", d.isToday && "bg-primary/8", d.isSunday && !d.isToday && "bg-rose-500/5"),
                cellClass: cn(
                    "group/cell !p-0",
                    d.isFuture ? "cursor-default" : "cursor-pointer hover:bg-muted/60",
                    d.isToday && "bg-primary/5",
                    d.isSunday && !d.isToday && "bg-rose-500/[0.04]",
                ),
                cellRenderer: (p) => <DayCell value={p.value} day={d} />,
                onCellClicked: (p) => {
                    if (d.isFuture || !p.data) return;
                    onCellClick({ empId: p.data._id, name: p.data.name, dateStr: d.dateStr, code: codeOf(p.value) });
                },
            });
        });

        cols.push(
            summaryCol("Full", "fullDay", STATUS.FD.text, { headerTooltip: "Full days this month" }),
            summaryCol("Half", "halfDays", STATUS.HD.text, { headerTooltip: "Half days this month" }),
            summaryCol("Absent", "absent", STATUS.A.text, { width: 72, headerTooltip: "Absent working days so far (Sundays excluded)" }),
            summaryCol("Payable", "totalPresent", "text-foreground", { width: 80, headerTooltip: "Full days + ½ × half days" }),
        );
        return cols;
    }, [monthDays, isMobile, onCellClick]);

    return (
        <AgGridTable
            ref={ref}
            rowData={rowData}
            columnDefs={columnDefs}
            defaultColDef={{ filter: false, suppressHeaderMenuButton: true, suppressMovable: true }}
            isLoading={isLoading}
            searchPlaceholder="Search employee..."
            enableExport={false}
            pagination={rowData.length > 25}
            pageSize={25}
            pageSizeOptions={[25, 50, 100]}
            headerHeight={52}
            rowHeight={42}
            rowSelection="none"
            suppressCellFocus
            height="max(420px, calc(100vh - 380px))"
            noRowsMessage="No active employees for this month."
            toolbarActions={toolbarActions}
        />
    );
});

AttendanceRegister.displayName = "AttendanceRegister";

export default AttendanceRegister;
