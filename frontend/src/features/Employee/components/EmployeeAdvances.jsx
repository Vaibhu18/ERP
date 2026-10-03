import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineArrowDownTray, HiOutlineArrowPath, HiOutlineBanknotes, HiOutlineDocumentArrowDown } from "react-icons/hi2";

import AgGridTable from "@/components/reusables/AgGridTable";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import { formatDateToISO } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";
import { exportToExcel } from "@/utils/excelExport";
import { useEmployee } from "../employeeContext";
import GiveAdvanceModal from "./GiveAdvanceModal";

const CENTER = "flex items-center justify-center text-center text-xs";
const HEADER_CENTER = "text-center flex items-center justify-center font-bold text-xs";

/**
 * Employees who currently owe an advance, with how much. "Give Advance" adds a new amount to what they
 * already owe; "Receive Advance" records money they pay back; Payroll also brings it down as it is
 * deducted from salary.
 */
const EmployeeAdvances = () => {
    const { employees, isLoading, getEmployeeList } = useEmployee();

    // Open dialog: { mode: "give" | "receive", employee } (employee null = choose inside the dialog)
    const [dialog, setDialog] = useState(null);
    const [isExporting, setIsExporting] = useState(false);
    const gridRef = useRef(null);

    const withAdvance = useMemo(
        () =>
            employees
                .filter((e) => e.isDelete !== true && Number(e.advancedAmount || 0) > 0)
                .sort((a, b) => Number(b.advancedAmount) - Number(a.advancedAmount)),
        [employees]
    );
    const total = useMemo(() => withAdvance.reduce((sum, e) => sum + Number(e.advancedAmount || 0), 0), [withAdvance]);

    const handleRefresh = async () => {
        try {
            await getEmployeeList();
            toast.success("Advances refreshed");
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Something went wrong", { description: message });
        }
    };

    const handleExport = async () => {
        const rows = gridRef.current?.getVisibleRows?.() ?? withAdvance;
        if (!rows || rows.length === 0) {
            toast.error("No advances to export");
            return;
        }
        setIsExporting(true);
        try {
            await exportToExcel({
                data: rows,
                columns: [
                    { header: "#", key: "index", type: "index", formatter: (_, __, i) => i + 1 },
                    { header: "Employee ID", key: "employeeCode" },
                    { header: "Employee Name", key: "name" },
                    { header: "Type", key: "employeeType" },
                    { header: "Contact Number", key: "contact" },
                    { header: "Advance Outstanding (₹)", key: "advancedAmount", type: "currency", total: true, formatter: (v) => Number(v || 0) },
                ],
                fileName: `Employee_Advances_${formatDateToISO(new Date())}`,
                sheetName: "Advances",
                title: "Employee Advances",
                filters: [{ label: "Search", value: gridRef.current?.getSearchText?.() }],
            });
            toast.success("Excel file exported");
        } catch (err) {
            toast.error("Export failed", { description: err?.message || "Could not generate Excel file." });
        } finally {
            setIsExporting(false);
        }
    };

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
                field: "actions",
                width: 175,
                minWidth: 165,
                maxWidth: 195,
                sortable: false,
                filter: false,
                cellRenderer: (p) => {
                    const employee = p.data;
                    if (!employee) return null;
                    const inactive = employee.isActive === false;
                    return (
                        <div className="flex items-center gap-1.5 h-full">
                            <button
                                type="button"
                                onClick={() => setDialog({ mode: "give", employee })}
                                disabled={inactive}
                                title={inactive ? "Activate the employee to give an advance" : "Give more advance"}
                                aria-label="Give more advance"
                                className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md border border-border bg-card hover:bg-muted text-foreground text-[11px] font-semibold transition-colors cursor-pointer shadow-2xs disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <HiOutlineBanknotes className="w-3.5 h-3.5 text-primary" />
                                <span>Give</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setDialog({ mode: "receive", employee })}
                                title="Receive advance back"
                                aria-label="Receive advance back"
                                className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-[11px] font-semibold shadow-2xs transition-all cursor-pointer active:scale-98"
                            >
                                <HiOutlineArrowDownTray className="w-3.5 h-3.5" />
                                <span>Receive</span>
                            </button>
                        </div>
                    );
                },
            },
            { headerName: "Employee ID", field: "employeeCode", width: 130, cellClass: "font-mono text-xs font-semibold text-primary", valueFormatter: (p) => p.value || "—" },
            { headerName: "Employee", field: "name", minWidth: 190, flex: 1, cellClass: "text-xs font-semibold text-foreground" },
            { headerName: "Type", field: "employeeType", width: 120, cellClass: CENTER, headerClass: HEADER_CENTER },
            { headerName: "Contact", field: "contact", width: 150, cellClass: CENTER, headerClass: HEADER_CENTER },
            {
                headerName: "Advance Outstanding",
                field: "advancedAmount",
                width: 190,
                valueFormatter: (p) => formatINR(p.value),
                cellClass: "flex items-center justify-center text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400",
                headerClass: HEADER_CENTER,
            },
        ],
        []
    );

    return (
        <div className="w-full space-y-3">
            <AgGridTable
                ref={gridRef}
                rowData={withAdvance}
                columnDefs={columnDefs}
                getRowId={(p) => String(p.data._id || p.data.id)}
                isLoading={isLoading}
                enableSearch
                searchPlaceholder="Search by employee name, ID, contact..."
                enableExport={false}
                pageSize={15}
                pageSizeOptions={[10, 15, 25, 50, 100]}
                height="calc(100vh - 250px)"
                noRowsMessage="No employee has an advance right now. Click 'Give Advance' to lend money ahead of salary."
                toolbarActions={
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                        <div className="col-span-2 flex h-9 items-center justify-center rounded-lg border border-border/70 bg-muted/20 px-3 text-xs sm:col-span-1">
                            <span className="mr-1.5 text-muted-foreground">Total outstanding:</span>
                            <span className="font-bold tabular-nums text-amber-600 dark:text-amber-400">{formatINR(total)}</span>
                        </div>
                        <Button type="button" size="sm" onClick={() => setDialog({ mode: "give", employee: null })} className="h-9 cursor-pointer justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold">
                            <HiOutlineBanknotes className="size-4" />
                            <span>Give Advance</span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDialog({ mode: "receive", employee: null })}
                            disabled={withAdvance.length === 0}
                            className="h-9 cursor-pointer justify-center gap-1.5 rounded-lg border-border/80 px-3 text-xs font-semibold shadow-xs"
                        >
                            <HiOutlineArrowDownTray className="size-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Receive Advance</span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRefresh}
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
                            disabled={isExporting || withAdvance.length === 0}
                            className="h-9 cursor-pointer justify-center gap-1.5 rounded-lg border-border/80 px-3 text-xs font-semibold shadow-xs"
                        >
                            {isExporting ? <CgSpinner className="size-4 animate-spin text-primary" /> : <HiOutlineDocumentArrowDown className="size-4 text-primary" />}
                            <span>Export Excel</span>
                        </Button>
                    </div>
                }
            />

            {/* Row buttons: that employee. Toolbar buttons: choose the employee inside (any active one to give, one who owes to receive). */}
            <GiveAdvanceModal isOpen={Boolean(dialog)} mode={dialog?.mode} employee={dialog?.employee} onClose={() => setDialog(null)} />
        </div>
    );
};

export default EmployeeAdvances;
