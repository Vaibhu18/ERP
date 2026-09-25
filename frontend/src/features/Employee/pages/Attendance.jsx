import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    HiOutlineCalendar,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlinePlus,
    HiOutlineChevronLeft,
    HiOutlineChevronRight,
    HiOutlineCheck,
    HiOutlineUsers,
    HiOutlineCheckBadge,
    HiOutlineClock,
    HiOutlineCheckCircle,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Button } from "@/components/ui/button";
import { attendanceService } from "../attendance.service";
import { useEmployee } from "../employeeContext";
import { exportToExcel } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];

const getMonthDates = (year, monthIndex) => {
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const days = [];
    for (let day = 1; day <= totalDays; day++) {
        const dateObj = new Date(year, monthIndex, day);
        const dayName = dateObj.toLocaleDateString("en-US", { weekday: "short" });
        const dateStr = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const isWeekend = dateObj.getDay() === 0; // Sunday
        days.push({
            day,
            dayName,
            dateStr,
            isWeekend,
        });
    }
    return days;
};

// Clean 2-row custom header for Day columns (e.g. "01" on top, "Tu" below)
const CustomDayHeader = ({ day, dayName, isWeekend }) => {
    return (
        <div className="flex flex-col items-center justify-center w-full py-1 leading-tight select-none pointer-events-none">
            <span className={`text-xs font-bold ${isWeekend ? "text-rose-500" : "text-foreground"}`}>
                {String(day).padStart(2, "0")}
            </span>
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${isWeekend ? "text-rose-400 font-bold" : "text-muted-foreground/70"}`}>
                {dayName.slice(0, 2)}
            </span>
        </div>
    );
};

const AttendancePage = () => {
    const { employees, getEmployeeList } = useEmployee();
    const gridRef = useRef(null);

    // Date / Month Navigation state
    const today = useMemo(() => new Date(), []);
    const todayStr = useMemo(
        () =>
            `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
        [today]
    );
    const [currentYear, setCurrentYear] = useState(() => today.getFullYear());
    const [currentMonth, setCurrentMonth] = useState(() => today.getMonth());

    // Attendance records from backend
    const [attendanceData, setAttendanceData] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    // Single Mark / Update Attendance Dialog State
    const [isMarkDialogOpen, setIsMarkDialogOpen] = useState(false);
    const [markForm, setMarkForm] = useState({
        empId: "",
        date: todayStr,
        status: "Full Day",
    });
    const [isSubmittingMark, setIsSubmittingMark] = useState(false);

    // Compute month days list
    const monthDays = useMemo(() => getMonthDates(currentYear, currentMonth), [currentYear, currentMonth]);
    const startDateStr = monthDays[0]?.dateStr;
    const endDateStr = monthDays[monthDays.length - 1]?.dateStr;

    // Fetch monthly attendance from API
    const fetchAttendance = useCallback(async () => {
        if (!startDateStr || !endDateStr) return;
        setIsLoading(true);
        try {
            const res = await attendanceService.getAllAttendance({
                startDate: startDateStr,
                endDate: endDateStr,
            });
            const data = res?.data?.data?.attendance || [];
            setAttendanceData(Array.isArray(data) ? data : []);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        } finally {
            setIsLoading(false);
        }
    }, [startDateStr, endDateStr]);

    useEffect(() => {
        let isCancelled = false;
        const load = async () => {
            if (!startDateStr || !endDateStr) return;
            setIsLoading(true);
            try {
                const res = await attendanceService.getAllAttendance({
                    startDate: startDateStr,
                    endDate: endDateStr,
                });
                if (!isCancelled) {
                    const data = res?.data?.data?.attendance || [];
                    setAttendanceData(Array.isArray(data) ? data : []);
                }
            } catch (err) {
                if (!isCancelled) {
                    const { title, message } = errorFormatter(err);
                    toast.error(title, { description: message });
                }
            } finally {
                if (!isCancelled) {
                    setIsLoading(false);
                }
            }
        };

        load();

        return () => {
            isCancelled = true;
        };
    }, [startDateStr, endDateStr]);

    // Ensure employees list is loaded
    useEffect(() => {
        if (!employees || employees.length === 0) {
            getEmployeeList();
        }
    }, [employees, getEmployeeList]);

    // Format employee options for SearchableSelect
    const employeeOptions = useMemo(() => {
        return (employees || []).map((emp) => ({
            value: emp._id || emp.id,
            label: emp.name || "Unnamed Employee",
            subLabel: emp.contact ? `Phone: ${emp.contact}` : (emp.email || ""),
            badge: emp.designation || emp.role || "",
        }));
    }, [employees]);

    // Month Navigation Handlers
    const handlePrevMonth = () => {
        if (currentMonth === 0) {
            setCurrentMonth(11);
            setCurrentYear((prev) => prev - 1);
        } else {
            setCurrentMonth((prev) => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentMonth(0);
            setCurrentYear((prev) => prev + 1);
        } else {
            setCurrentMonth((prev) => prev + 1);
        }
    };

    // Reset all dates to today / current month
    const handleResetToCurrentMonth = () => {
        const now = new Date();
        setCurrentYear(now.getFullYear());
        setCurrentMonth(now.getMonth());
        if (gridRef.current?.setQuickFilter) {
            gridRef.current.setQuickFilter("");
        }
        toast.info("Reset to current month & today");
    };

    // Aggregate monthly statistics
    const stats = useMemo(() => {
        let totalFullDays = 0;
        let totalHalfDays = 0;
        let totalAbsentDays = 0;
        const totalEmployees = attendanceData.length;

        const todayDayNum = today.getDate();
        const isCurrentMonthView = today.getFullYear() === currentYear && today.getMonth() === currentMonth;
        let presentTodayCount = 0;

        attendanceData.forEach((emp) => {
            totalFullDays += emp.fullDay || 0;
            totalHalfDays += emp.halfDays || 0;
            const absent = (monthDays.length) - (emp.fullDay || 0) - (emp.halfDays || 0);
            totalAbsentDays += Math.max(0, absent);

            if (isCurrentMonthView && emp.attendance && emp.attendance[todayDayNum - 1]) {
                const todayStatus = emp.attendance[todayDayNum - 1];
                if (todayStatus === "FD" || todayStatus === "HD") {
                    presentTodayCount++;
                }
            }
        });

        return {
            totalEmployees,
            totalFullDays,
            totalHalfDays,
            totalAbsentDays,
            presentTodayCount,
        };
    }, [attendanceData, monthDays.length, currentYear, currentMonth, today]);

    // Open mark dialog for specific cell/employee
    const handleOpenCellMark = useCallback((empId, dateStr, currentStatus) => {
        let status = "Full Day";
        if (currentStatus === "HD") {
            status = "Half Day";
        } else if (currentStatus === "Absent" || currentStatus === "A") {
            status = "Absent";
        }

        setMarkForm({
            empId: empId || "",
            date: dateStr,
            status,
        });
        setIsMarkDialogOpen(true);
    }, []);

    // Handle single mark/update attendance modal submission
    const handleMarkSubmit = async (e) => {
        e?.preventDefault();
        if (!markForm.empId) {
            toast.error("Please select an employee");
            return;
        }
        if (!markForm.date) {
            toast.error("Please select a valid date");
            return;
        }

        setIsSubmittingMark(true);
        try {
            await attendanceService.markAttendance({
                empId: markForm.empId,
                date: markForm.date,
                status: markForm.status,
            });

            const empName = employees.find((e) => (e._id || e.id) === markForm.empId)?.name || "Employee";
            toast.success("Attendance Updated", {
                description: `${empName} marked as ${markForm.status} for ${markForm.date}.`,
                style: { color: "#16a34a" },
            });

            setIsMarkDialogOpen(false);
            fetchAttendance();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title, { description: message });
        } finally {
            setIsSubmittingMark(false);
        }
    };

    // Transform attendance data into row objects for AG Grid
    const rowData = useMemo(() => {
        return attendanceData.map((emp) => {
            const row = {
                _id: emp._id,
                name: emp.name || "-",
                fullDay: emp.fullDay || 0,
                halfDays: emp.halfDays || 0,
                absent: Math.max(0, monthDays.length - (emp.fullDay || 0) - (emp.halfDays || 0)),
                totalPresent: (emp.fullDay || 0) + (emp.halfDays || 0) * 0.5,
            };

            monthDays.forEach((d, idx) => {
                row[`day_${d.day}`] = emp.attendance?.[idx] || "-";
            });

            return row;
        });
    }, [attendanceData, monthDays]);

    // Build AG Grid column definitions
    const columnDefs = useMemo(() => {
        const cols = [
            // Row Serial Number (sticky pinned left)
            {
                headerName: "#",
                valueGetter: (params) => (params.node ? params.node.rowIndex + 1 + "." : ""),
                width: 50,
                minWidth: 48,
                maxWidth: 55,
                pinned: "left",
                sortable: false,
                filter: false,
                suppressHeaderMenuButton: true,
                suppressHeaderFilterButton: true,
                suppressMovable: true,
                menuTabs: [],
                cellClass: "font-mono text-xs text-muted-foreground",
                headerClass: "text-center flex items-center justify-center font-bold text-xs border-r border-border/50",
            },

            // Employee Name (sticky pinned left)
            {
                headerName: "Employee Name",
                field: "name",
                minWidth: 190,
                width: 220,
                pinned: "left",
                sortable: true,
                filter: false,
                headerClass: "font-bold text-xs border-r border-border/80 px-3",
                cellClass: "font-semibold text-foreground",
            },
        ];

        // Day Columns 1 to 28/29/30/31 with 2-row custom header & badge renderers
        monthDays.forEach((d) => {
            cols.push({
                headerComponent: () => <CustomDayHeader day={d.day} dayName={d.dayName} isWeekend={d.isWeekend} />,
                headerTooltip: `${d.day} ${MONTHS[currentMonth]} ${currentYear} (${d.dayName}) - Click to mark`,
                field: `day_${d.day}`,
                width: 48,
                minWidth: 44,
                maxWidth: 52,
                sortable: false,
                filter: false,
                resizable: false,
                suppressHeaderMenuButton: true,
                suppressHeaderFilterButton: true,
                suppressMovable: true,
                menuTabs: [],
                headerClass: `text-center !px-0 flex items-center justify-center border-r border-border/30 ${d.isWeekend ? "bg-rose-500/5 dark:bg-rose-500/10" : ""
                    }`,
                cellClass: `text-center flex items-center justify-center !p-0 cursor-pointer hover:bg-emerald-500/15 transition-colors border-r border-border/30 ${d.isWeekend ? "bg-rose-500/[0.03] dark:bg-rose-500/[0.05]" : ""
                    }`,
                cellRenderer: (params) => {
                    const val = params.value;
                    if (val === "FD") {
                        return (
                            <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] leading-none select-none border border-emerald-500/25 transition-transform hover:scale-110 shadow-2xs">
                                FD
                            </span>
                        );
                    }
                    if (val === "HD") {
                        return (
                            <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold text-[10px] leading-none select-none border border-amber-500/25 transition-transform hover:scale-110 shadow-2xs">
                                HD
                            </span>
                        );
                    }
                    if (val === "A" || val === "Absent") {
                        return (
                            <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold text-[10px] leading-none select-none border border-rose-500/25 transition-transform hover:scale-110 shadow-2xs">
                                A
                            </span>
                        );
                    }
                    return (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded text-muted-foreground/30 hover:text-emerald-500 text-xs font-bold leading-none select-none transition-colors">
                            -
                        </span>
                    );
                },
                onCellClicked: (params) => {
                    handleOpenCellMark(params.data._id, d.dateStr, params.value);
                },
            });
        });

        // Summary Columns (FD, HD, Absent, Total)
        cols.push(
            {
                headerName: "FD",
                headerTooltip: "Total Full Days",
                field: "fullDay",
                width: 54,
                minWidth: 48,
                maxWidth: 62,
                sortable: true,
                filter: false,
                suppressHeaderMenuButton: true,
                suppressHeaderFilterButton: true,
                menuTabs: [],
                cellClass: "font-bold text-emerald-600 dark:text-emerald-400 text-center flex items-center justify-center bg-emerald-500/[0.04] !px-1 border-l border-border/60",
                headerClass: "text-emerald-600 dark:text-emerald-400 font-bold text-center !px-1 border-l border-border/60 text-xs",
            },
            {
                headerName: "HD",
                headerTooltip: "Total Half Days",
                field: "halfDays",
                width: 54,
                minWidth: 48,
                maxWidth: 62,
                sortable: true,
                filter: false,
                suppressHeaderMenuButton: true,
                suppressHeaderFilterButton: true,
                menuTabs: [],
                cellClass: "font-bold text-amber-600 dark:text-amber-400 text-center flex items-center justify-center bg-amber-500/[0.04] !px-1 border-r border-border/30",
                headerClass: "text-amber-600 dark:text-amber-400 font-bold text-center !px-1 border-r border-border/30 text-xs",
            },
            {
                headerName: "Absent",
                headerTooltip: "Total Absent Days",
                field: "absent",
                width: 64,
                minWidth: 56,
                maxWidth: 72,
                sortable: true,
                filter: false,
                suppressHeaderMenuButton: true,
                suppressHeaderFilterButton: true,
                menuTabs: [],
                cellClass: "font-bold text-rose-600 dark:text-rose-400 text-center flex items-center justify-center bg-rose-500/[0.04] !px-1 border-r border-border/30",
                headerClass: "text-rose-600 dark:text-rose-400 font-bold text-center !px-1 border-r border-border/30 text-xs",
            },
            {
                headerName: "Total",
                headerTooltip: "Total Present Units (FD + 0.5 * HD)",
                field: "totalPresent",
                width: 64,
                minWidth: 56,
                maxWidth: 75,
                sortable: true,
                filter: false,
                suppressHeaderMenuButton: true,
                suppressHeaderFilterButton: true,
                menuTabs: [],
                cellClass: "font-bold text-foreground text-center flex items-center justify-center bg-muted/30 !px-1 border-r border-border/60",
                headerClass: "text-foreground font-bold text-center !px-1 border-r border-border/60 text-xs",
            }
        );

        return cols;
    }, [monthDays, currentMonth, currentYear, handleOpenCellMark]);

    // Export Monthly Attendance Sheet to Excel
    const handleExportMonthlyExcel = async () => {
        if (attendanceData.length === 0) {
            toast.error("No attendance records to export");
            return;
        }

        setIsExporting(true);
        try {
            const monthName = MONTHS[currentMonth];
            const fileName = `Attendance_${monthName}_${currentYear}`;

            const columns = [
                { header: "#", key: "srNo", width: 6 },
                { header: "Employee Name", key: "name", width: 25 },
            ];

            monthDays.forEach((d) => {
                columns.push({
                    header: `${d.day} (${d.dayName})`,
                    key: `day_${d.day}`,
                    width: 9,
                });
            });

            columns.push(
                { header: "Full Days", key: "fullDay", width: 12 },
                { header: "Half Days", key: "halfDays", width: 12 },
                { header: "Absent", key: "absent", width: 10 },
                { header: "Total Present", key: "totalPresent", width: 14 }
            );

            const rows = attendanceData.map((emp, index) => {
                const row = {
                    srNo: index + 1,
                    name: emp.name || "-",
                    fullDay: emp.fullDay || 0,
                    halfDays: emp.halfDays || 0,
                    absent: Math.max(0, monthDays.length - (emp.fullDay || 0) - (emp.halfDays || 0)),
                    totalPresent: (emp.fullDay || 0) + (emp.halfDays || 0) * 0.5,
                };

                monthDays.forEach((d, idx) => {
                    const status = emp.attendance?.[idx] || "-";
                    row[`day_${d.day}`] = status === "FD" ? "Full Day" : status === "HD" ? "Half Day" : status === "A" ? "Absent" : "-";
                });

                return row;
            });

            await exportToExcel({
                columns,
                data: rows,
                sheetName: `${monthName} ${currentYear}`,
                fileName,
            });

            toast.success("Excel Export Ready", {
                description: `Downloaded ${fileName}.xlsx`,
                style: { color: "#16a34a" },
            });
        } catch (err) {
            console.error("Attendance Excel export failed:", err);
            toast.error("Export Failed", {
                description: "Unable to generate Excel file. Please try again.",
            });
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <div className="w-full space-y-4 p-1">
            {/* Row 1: Page Heading & Month Navigation */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/70 pb-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                        <HiOutlineCalendar className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2 flex-wrap">
                            <span>Attendance Register</span>
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border/60">
                                {MONTHS[currentMonth]} {currentYear}
                            </span>
                        </h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Track daily presence, half days, and monthly attendance sheets.
                        </p>
                    </div>
                </div>

                {/* Month Navigator Controls & Reset */}
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center rounded-lg border border-border bg-card shadow-2xs p-1">
                        <button
                            type="button"
                            onClick={handlePrevMonth}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="Previous Month"
                        >
                            <HiOutlineChevronLeft className="w-4 h-4" />
                        </button>

                        <div className="px-3 text-xs font-bold text-foreground tracking-wide select-none min-w-[120px] text-center">
                            {MONTHS[currentMonth]} {currentYear}
                        </div>

                        <button
                            type="button"
                            onClick={handleNextMonth}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            title="Next Month"
                        >
                            <HiOutlineChevronRight className="w-4 h-4" />
                        </button>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleResetToCurrentMonth}
                        className="h-9 px-3 rounded-lg border-border bg-card hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                        title="Reset to current month and today's date"
                    >
                        <HiOutlineArrowPath className="w-3.5 h-3.5 text-primary" />
                        <span>Reset</span>
                    </Button>
                </div>
            </div>

            {/* Row 2: Summary Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-border transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Staff</span>
                        <div className="w-7 h-7 rounded-lg bg-slate-500/10 flex items-center justify-center">
                            <HiOutlineUsers className="w-4 h-4 text-slate-500" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-foreground">{stats.totalEmployees}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Active employees</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-primary/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Present Today</span>
                        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                            <HiOutlineCheckBadge className="w-4 h-4 text-primary" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-primary">
                        {stats.presentTodayCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Logged for today</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-teal-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Month Full Days</span>
                        <div className="w-7 h-7 rounded-lg bg-teal-500/10 flex items-center justify-center">
                            <HiOutlineCheckCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-teal-600 dark:text-teal-400">
                        {stats.totalFullDays}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Full Day shifts</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-amber-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Month Half Days</span>
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                            <HiOutlineClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
                        {stats.totalHalfDays}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Half Day shifts</div>
                </div>
            </div>

            {/* Row 3: AG Grid Attendance Table with Custom Headers and Crisp Rendering */}
            <AgGridTable
                ref={gridRef}
                rowData={rowData}
                columnDefs={columnDefs}
                defaultColDef={{
                    sortable: false,
                    filter: false,
                    resizable: false,
                    suppressHeaderMenuButton: true,
                    suppressHeaderFilterButton: true,
                }}
                isLoading={isLoading}
                searchPlaceholder="Filter employee by name..."
                enableSearch={true}
                enableExport={false}
                pagination={true}
                pageSize={25}
                pageSizeOptions={[15, 25, 50, 100]}
                headerHeight={48}
                rowHeight={40}
                rowSelection="none"
                suppressRowClickSelection={true}
                suppressCellFocus={true}
                height="calc(100vh - 290px)"
                noRowsMessage="No attendance records found for this period."
                toolbarActions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        {/* Row 1 on mobile: Refresh & Export Excel */}
                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={fetchAttendance}
                                disabled={isLoading}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                title="Refresh Attendance Data"
                            >
                                <HiOutlineArrowPath className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
                                <span>Refresh</span>
                            </Button>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleExportMonthlyExcel}
                                disabled={isExporting || attendanceData.length === 0}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                title="Export Monthly Attendance to Excel"
                            >
                                {isExporting ? (
                                    <CgSpinner className="w-4 h-4 animate-spin text-primary" />
                                ) : (
                                    <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
                                )}
                                <span>Export Excel</span>
                            </Button>
                        </div>

                        {/* Row 2 on mobile: Mark Attendance takes full width */}
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                                setMarkForm({
                                    empId: employees[0]?._id || employees[0]?.id || "",
                                    date: todayStr,
                                    status: "Full Day",
                                });
                                setIsMarkDialogOpen(true);
                            }}
                            className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                        >
                            <HiOutlinePlus className="w-4 h-4" />
                            <span>Mark Attendance</span>
                        </Button>
                    </div>
                }
            />

            {/* Matrix Legend */}
            <div className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-card text-xs text-muted-foreground flex-wrap gap-3 shadow-2xs">
                <div className="flex items-center gap-4 flex-wrap">
                    <span className="font-semibold text-foreground text-[11px]">Legend:</span>
                    <div className="flex items-center gap-1.5">
                        <span className="w-6 h-5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold text-[10px] flex items-center justify-center border border-emerald-500/25">FD</span>
                        <span>Full Day (1.0)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-6 h-5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 font-bold text-[10px] flex items-center justify-center border border-amber-500/25">HD</span>
                        <span>Half Day (0.5)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-6 h-5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-400 font-bold text-[10px] flex items-center justify-center border border-rose-500/25">A</span>
                        <span>Absent (0.0)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-6 h-5 rounded text-muted-foreground/40 text-[11px] font-bold flex items-center justify-center">-</span>
                        <span>Unmarked / Off</span>
                    </div>
                </div>
                <div className="text-[11px] text-muted-foreground italic">
                    Click any day cell in the table to mark or update employee attendance.
                </div>
            </div>

            {/* Mark / Update Attendance Modal / Dialog */}
            <Dialog open={isMarkDialogOpen} onOpenChange={setIsMarkDialogOpen}>
                <DialogContent className="w-[95vw] sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 text-sm">
                                <HiOutlineCalendar className="w-4 h-4" />
                            </span>
                            <span>Mark / Update Attendance</span>
                        </DialogTitle>
                        <DialogDescription>
                            Select an employee to record, change status, or unmark attendance.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleMarkSubmit} className="space-y-4 py-2">
                        {/* Searchable Select Employee */}
                        <div>
                            <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                Select Employee <span className="text-red-500">*</span>
                            </label>
                            <SearchableSelect
                                options={employeeOptions}
                                value={markForm.empId}
                                onChange={(val) => setMarkForm((prev) => ({ ...prev, empId: val }))}
                                placeholder="Search employee by name or phone..."
                                searchPlaceholder="Type name or phone number..."
                                emptyText="No employees found matching search."
                            />
                        </div>

                        {/* Date Picker */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="block text-xs font-semibold text-foreground/80">
                                    Attendance Date <span className="text-red-500">*</span>
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setMarkForm((prev) => ({ ...prev, date: todayStr }))}
                                    className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                                >
                                    Set Today
                                </button>
                            </div>
                            <input
                                type="date"
                                required
                                value={markForm.date}
                                onChange={(e) => setMarkForm((prev) => ({ ...prev, date: e.target.value }))}
                                className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-ring focus:ring-1 focus:ring-ring"
                            />
                        </div>

                        {/* Attendance Status (Full Day, Half Day, Absent, Unmark) */}
                        <div>
                            <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                Attendance Status <span className="text-red-500">*</span>
                            </label>
                            <Select
                                value={markForm.status}
                                onValueChange={(val) => setMarkForm((prev) => ({ ...prev, status: val }))}
                            >
                                <SelectTrigger className="w-full h-10">
                                    <SelectValue placeholder="Select Status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Full Day">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Full Day</span>
                                            <span className="text-xs text-muted-foreground">(FD - 1.0)</span>
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="Half Day">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                            <span className="font-semibold text-amber-600 dark:text-amber-400">Half Day</span>
                                            <span className="text-xs text-muted-foreground">(HD - 0.5)</span>
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="Absent">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                                            <span className="font-semibold text-rose-600 dark:text-rose-400">Absent</span>
                                            <span className="text-xs text-muted-foreground">(A - Off)</span>
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="Unmark">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                                            <span className="font-semibold text-slate-500">Unmark</span>
                                            <span className="text-xs text-muted-foreground">(Clear record)</span>
                                        </div>
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <DialogFooter className="pt-3 gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsMarkDialogOpen(false)}
                                className="h-9 px-4 text-xs font-semibold cursor-pointer"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={isSubmittingMark}
                                className="h-9 px-4 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 disabled:opacity-60 gap-1.5"
                            >
                                {isSubmittingMark ? (
                                    <>
                                        <CgSpinner className="w-4 h-4 animate-spin" />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    <>
                                        <HiOutlineCheck className="w-4 h-4" />
                                        <span>Save Changes</span>
                                    </>
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default AttendancePage;
