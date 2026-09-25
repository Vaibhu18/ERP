import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlineChevronLeft,
    HiOutlineChevronRight,
    HiOutlineBanknotes,
    HiOutlineCheckCircle,
    HiOutlineClock,
    HiOutlineUsers,
    HiOutlineDocumentText,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineMagnifyingGlass,
    HiOutlineExclamationTriangle,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "@/components/ui/select";

import { paymentService } from "../payroll.service";
import { SalarySlipModal } from "../components/SalarySlipModal";
import { PaySalaryModal } from "../components/PaySalaryModal";
import { EditPaymentModal } from "../components/EditPaymentModal";
import { generateSalarySlipPdf, formatMonthLabel } from "../utils/salarySlipPdf";
import { exportToExcel } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { MONTHS_LIST, getYearOptions } from "@/utils/dateUtils";

export const PayrollPage = () => {
    const today = useMemo(() => new Date(), []);
    const currentYearStr = useMemo(() => String(today.getFullYear()), [today]);
    const currentMonthIndexStr = useMemo(() => String(today.getMonth()), [today]); // "0" to "11"

    // Filter state
    const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
    const [selectedMonthIndex, setSelectedMonthIndex] = useState(() => String(new Date().getMonth()));
    const [activeTab, setActiveTab] = useState("pending"); // "pending" | "paid"

    // Active query month string: "YYYY-MM"
    const activePaymentMonth = useMemo(() => {
        const m = String(Number(selectedMonthIndex) + 1).padStart(2, "0");
        return `${selectedYear}-${m}`;
    }, [selectedYear, selectedMonthIndex]);

    // Data states
    const [pendingEmployees, setPendingEmployees] = useState([]);
    const [paidPayments, setPaidPayments] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [searchText, setSearchText] = useState("");

    // Modal dialog states
    const [previewSlipTarget, setPreviewSlipTarget] = useState(null);
    const [paySalaryTarget, setPaySalaryTarget] = useState(null);
    const [editPaymentTarget, setEditPaymentTarget] = useState(null);
    const [deletePaymentTarget, setDeletePaymentTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const pendingGridRef = useRef(null);
    const paidGridRef = useRef(null);

    // Fetch payroll data for the selected month (manual reload)
    const fetchPayrollData = useCallback(async (monthStr = activePaymentMonth) => {
        setIsLoading(true);
        try {
            const [pendingRes, paidRes] = await Promise.all([
                paymentService.getPendingSalaryEmployees({ paymentMonth: monthStr }),
                paymentService.getPaidSalaryEmployees({ paymentMonth: monthStr }),
            ]);

            const pendingList = pendingRes?.data?.data?.pendingEmployees || [];
            const paidList = paidRes?.data?.data?.paidPayments || [];

            setPendingEmployees(pendingList);
            setPaidPayments(paidList);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Failed to Load Payroll", {
                description: message,
                style: { color: "#dc2626" },
            });
        } finally {
            setIsLoading(false);
        }
    }, [activePaymentMonth]);

    // Automatic month change trigger
    useEffect(() => {
        let isCancelled = false;
        const load = async () => {
            setIsLoading(true);
            try {
                const [pendingRes, paidRes] = await Promise.all([
                    paymentService.getPendingSalaryEmployees({ paymentMonth: activePaymentMonth }),
                    paymentService.getPaidSalaryEmployees({ paymentMonth: activePaymentMonth }),
                ]);

                if (!isCancelled) {
                    const pendingList = pendingRes?.data?.data?.pendingEmployees || [];
                    const paidList = paidRes?.data?.data?.paidPayments || [];

                    setPendingEmployees(pendingList);
                    setPaidPayments(paidList);
                }
            } catch (err) {
                if (!isCancelled) {
                    const { title, message } = errorFormatter(err);
                    toast.error(title || "Failed to Load Payroll", {
                        description: message,
                        style: { color: "#dc2626" },
                    });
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
    }, [activePaymentMonth]);

    // Quick Month Stepper (Previous / Next)
    const handleStepMonth = (direction) => {
        let yearNum = Number(selectedYear);
        let monthNum = Number(selectedMonthIndex) + direction;

        if (monthNum < 0) {
            monthNum = 11;
            yearNum -= 1;
        } else if (monthNum > 11) {
            monthNum = 0;
            yearNum += 1;
        }

        setSelectedYear(String(yearNum));
        setSelectedMonthIndex(String(monthNum));
    };

    // Summary KPIs
    const summaryStats = useMemo(() => {
        const totalPendingCount = pendingEmployees.length;
        const totalPendingAmount = pendingEmployees.reduce(
            (acc, curr) => acc + (Number(curr.netPayableAmount) || 0),
            0
        );

        const totalPaidCount = paidPayments.length;
        const totalPaidAmount = paidPayments.reduce(
            (acc, curr) => acc + (Number(curr.netPayableAmount) || 0),
            0
        );

        const totalGrossSalary =
            pendingEmployees.reduce((acc, curr) => acc + (Number(curr.grossSalary) || 0), 0) +
            paidPayments.reduce(
                (acc, curr) =>
                    acc +
                    (Number(curr.totalPayableDays || 0) * Number(curr.perDay || 0)),
                0
            );

        return {
            totalPendingCount,
            totalPendingAmount,
            totalPaidCount,
            totalPaidAmount,
            totalGrossSalary,
            totalEmployees: totalPendingCount + totalPaidCount,
        };
    }, [pendingEmployees, paidPayments]);

    // Action Handlers
    const handleGenerateSlip = useCallback((employee) => {
        setPreviewSlipTarget(employee);
    }, []);

    const handleOpenPayModal = useCallback((employee) => {
        setPaySalaryTarget(employee);
    }, []);

    const handlePaymentSuccess = useCallback(() => {
        fetchPayrollData(activePaymentMonth);
    }, [fetchPayrollData, activePaymentMonth]);

    const handleEditPayment = useCallback((payment) => {
        setEditPaymentTarget(payment);
    }, []);

    const handleUpdatePaymentSuccess = useCallback(() => {
        fetchPayrollData(activePaymentMonth);
    }, [fetchPayrollData, activePaymentMonth]);

    const handleDownloadPdf = useCallback((payment) => {
        try {
            generateSalarySlipPdf(payment);
            toast.success("Salary Slip Generated", {
                description: `PDF payslip for ${payment.empId?.name || "Employee"} downloaded.`,
                style: { color: "#16a34a" },
            });
        } catch (err) {
            console.error("PDF generation failed:", err);
            toast.error("PDF Download Failed", {
                description: "Could not render salary slip document.",
                style: { color: "#dc2626" },
            });
        }
    }, []);

    const handleConfirmDelete = async () => {
        if (!deletePaymentTarget) return;
        setIsDeleting(true);
        try {
            const paymentId = deletePaymentTarget._id || deletePaymentTarget.id;
            await paymentService.deletePayment(paymentId);

            toast.success("Payment Reverted Successfully", {
                description: `Salary record deleted. Funds refunded to ledger and employee moved to Pending.`,
                style: { color: "#16a34a" },
            });

            setDeletePaymentTarget(null);
            fetchPayrollData(activePaymentMonth);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Delete Failed", {
                description: message,
                style: { color: "#dc2626" },
            });
        } finally {
            setIsDeleting(false);
        }
    };

    // Excel Export
    const handleExportExcel = async () => {
        setIsExporting(true);
        try {
            if (activeTab === "pending") {
                const exportColumns = [
                    { header: "#", key: "index", width: 8, formatter: (_, __, i) => i + 1 },
                    { header: "Employee Name", key: "name", width: 25 },
                    { header: "Contact", key: "contact", width: 16 },
                    { header: "Gender", key: "gender", width: 12 },
                    { header: "Full Days", key: "fullDays", width: 12 },
                    { header: "Half Days", key: "halfDays", width: 12 },
                    { header: "Total Payable Days", key: "totalPayableDays", width: 18 },
                    {
                        header: "Rate / Day (Rs.)",
                        key: "perDay",
                        width: 15,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Gross Salary (Rs.)",
                        key: "grossSalary",
                        width: 16,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Standing Advance (Rs.)",
                        key: "standingAdvance",
                        width: 20,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Advance Deducted (Rs.)",
                        key: "advancedAmount",
                        width: 20,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Net Payable (Rs.)",
                        key: "netPayableAmount",
                        width: 18,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    { header: "Status", key: "status", width: 14 },
                ];

                const rows = pendingEmployees.map((emp) => ({
                    name: emp.name || "",
                    contact: emp.contact || "",
                    gender: emp.gender || "",
                    fullDays: emp.fullDays ?? 0,
                    halfDays: emp.halfDays ?? 0,
                    totalPayableDays: emp.totalPayableDays ?? 0,
                    perDay: emp.perDay ?? 0,
                    grossSalary: emp.grossSalary ?? 0,
                    standingAdvance: emp.standingAdvance ?? 0,
                    advancedAmount: emp.advancedAmount ?? 0,
                    netPayableAmount: emp.netPayableAmount ?? 0,
                    status: "Pending",
                }));

                await exportToExcel({
                    data: rows,
                    columns: exportColumns,
                    fileName: `Swara_Pending_Payroll_${activePaymentMonth}.xlsx`,
                    sheetName: "Pending Payroll",
                    title: `SWARA ENTERPRISES - PENDING SALARY (${formatMonthLabel(activePaymentMonth)})`,
                });
            } else {
                const exportColumns = [
                    { header: "#", key: "index", width: 8, formatter: (_, __, i) => i + 1 },
                    { header: "Employee Name", key: "name", width: 25 },
                    { header: "Contact", key: "contact", width: 16 },
                    { header: "Payment Month", key: "paymentMonth", width: 16 },
                    { header: "Payment Date", key: "paymentDate", width: 16 },
                    { header: "Total Days", key: "totalPayableDays", width: 14 },
                    {
                        header: "Rate / Day (Rs.)",
                        key: "perDay",
                        width: 15,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Gross Salary (Rs.)",
                        key: "grossSalary",
                        width: 16,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Advance Deducted (Rs.)",
                        key: "advancedAmount",
                        width: 20,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    {
                        header: "Net Paid (Rs.)",
                        key: "netPayableAmount",
                        width: 16,
                        formatter: (val) => `Rs.${Number(val || 0).toLocaleString("en-IN")}`,
                    },
                    { header: "Payment Mode", key: "paymentMode", width: 14 },
                    { header: "Disbursed By", key: "createdBy", width: 20 },
                    { header: "Status", key: "status", width: 14 },
                ];

                const rows = paidPayments.map((p) => {
                    const days = Number(p.totalPayableDays || 0);
                    const rate = Number(p.perDay || 0);
                    return {
                        name: p.empId?.name || "N/A",
                        contact: p.empId?.contact || "N/A",
                        paymentMonth: p.paymentMonth || "",
                        paymentDate: p.date ? new Date(p.date).toISOString().split("T")[0] : "",
                        totalPayableDays: days,
                        perDay: rate,
                        grossSalary: Number((days * rate).toFixed(2)),
                        advancedAmount: p.advancedAmount || 0,
                        netPayableAmount: p.netPayableAmount || 0,
                        paymentMode: p.paymentMode || "Cash",
                        createdBy: p.createdBy?.name || "Admin",
                        status: "Paid",
                    };
                });

                await exportToExcel({
                    data: rows,
                    columns: exportColumns,
                    fileName: `Swara_Paid_Payroll_${activePaymentMonth}.xlsx`,
                    sheetName: "Paid Payroll",
                    title: `SWARA ENTERPRISES - PAID SALARIES (${formatMonthLabel(activePaymentMonth)})`,
                });
            }

            toast.success("Excel File Exported Successfully!", {
                style: { color: "#16a34a" },
            });
        } catch (err) {
            console.error("Excel export error:", err);
            toast.error("Export Failed", {
                description: err?.message || "Could not export payroll data.",
                style: { color: "#dc2626" },
            });
        } finally {
            setIsExporting(false);
        }
    };

    // ==========================================
    // AG Grid Column Definitions: Pending Salary
    // ==========================================
    const pendingColumnDefs = useMemo(
        () => [
            {
                headerName: "#",
                field: "index",
                valueGetter: (params) => (params.node ? params.node.rowIndex + 1 + "." : ""),
                width: 55,
                minWidth: 50,
                maxWidth: 65,
                suppressMenu: true,
                sortable: false,
                filter: false,
                cellClass: "font-mono font-semibold text-muted-foreground text-center text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
            },
            {
                headerName: "Actions",
                field: "actions",
                width: 175,
                minWidth: 165,
                maxWidth: 195,
                sortable: false,
                filter: false,
                suppressMenu: true,
                cellRenderer: (params) => {
                    const emp = params.data;
                    if (!emp) return null;
                    return (
                        <div className="flex items-center gap-1.5 h-full">
                            <button
                                type="button"
                                onClick={() => handleGenerateSlip(emp)}
                                title="Generate & Preview Salary Slip"
                                className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md border border-border bg-card hover:bg-muted text-foreground text-[11px] font-semibold transition-colors cursor-pointer shadow-2xs"
                            >
                                <HiOutlineDocumentText className="w-3.5 h-3.5 text-primary" />
                                <span>Salary</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleOpenPayModal(emp)}
                                title="Pay Salary"
                                className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white text-[11px] font-semibold shadow-2xs transition-all cursor-pointer active:scale-98"
                            >
                                <HiOutlineBanknotes className="w-3.5 h-3.5" />
                                <span>Pay</span>
                            </button>
                        </div>
                    );
                },
            },
            {
                headerName: "Employee Name",
                field: "name",
                minWidth: 190,
                flex: 1.5,
                cellRenderer: (params) => {
                    const emp = params.data;
                    if (!emp) return null;
                    return (
                        <div className="flex flex-col justify-center leading-tight py-1">
                            <span className="font-bold text-foreground text-xs">{emp.name}</span>
                            <span className="text-[11px] text-muted-foreground mt-0.5">
                                {emp.contact || "No Contact"} &bull; {emp.gender || "Employee"}
                            </span>
                        </div>
                    );
                },
            },
            {
                headerName: "Full Days",
                field: "fullDays",
                width: 110,
                minWidth: 90,
                cellClass: "justify-center text-center font-semibold text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => params.value ?? 0,
            },
            {
                headerName: "Half Days",
                field: "halfDays",
                width: 110,
                minWidth: 90,
                cellClass: "justify-center text-center font-semibold text-amber-600 dark:text-amber-400 text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => params.value ?? 0,
            },
            {
                headerName: "Total Days",
                field: "totalPayableDays",
                width: 120,
                minWidth: 100,
                cellClass: "justify-center text-center font-bold text-primary text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `${params.value ?? 0}`,
            },
            {
                headerName: "Rate / Day",
                field: "perDay",
                width: 125,
                minWidth: 105,
                cellClass: "justify-center text-center font-bold text-foreground text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Gross Salary",
                field: "grossSalary",
                width: 135,
                minWidth: 115,
                cellClass: "justify-center text-center font-bold text-foreground text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Advanced",
                field: "standingAdvance",
                width: 130,
                minWidth: 110,
                cellClass: "justify-center text-center font-medium text-foreground text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Adv Deduction",
                field: "advancedAmount",
                width: 140,
                minWidth: 115,
                cellClass: "justify-center text-center font-semibold text-rose-600 dark:text-rose-400 text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Net Payable",
                field: "netPayableAmount",
                width: 140,
                minWidth: 125,
                cellClass: "justify-center text-center font-bold text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
        ],
        [handleGenerateSlip, handleOpenPayModal]
    );

    // ==========================================
    // AG Grid Column Definitions: Paid Salary
    // ==========================================
    const paidColumnDefs = useMemo(
        () => [
            {
                headerName: "#",
                field: "index",
                valueGetter: (params) => (params.node ? params.node.rowIndex + 1 + "." : ""),
                width: 55,
                minWidth: 50,
                maxWidth: 65,
                suppressMenu: true,
                sortable: false,
                filter: false,
                cellClass: "font-mono font-semibold text-muted-foreground text-center text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
            },
            {
                headerName: "Actions",
                field: "actions",
                width: 125,
                minWidth: 115,
                maxWidth: 140,
                sortable: false,
                filter: false,
                suppressMenu: true,
                cellRenderer: (params) => {
                    const payment = params.data;
                    if (!payment) return null;
                    return (
                        <div className="flex items-center gap-1.5 h-full">
                            <button
                                type="button"
                                onClick={() => handleEditPayment(payment)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary transition-colors cursor-pointer"
                                title="Edit Payment Record"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeletePaymentTarget(payment)}
                                className="p-1.5 rounded-md hover:bg-red-500/10 text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                                title="Delete & Revert Payment"
                            >
                                <HiOutlineTrash className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDownloadPdf(payment)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary transition-colors cursor-pointer"
                                title="Download Salary Slip PDF"
                            >
                                <HiOutlineDocumentText className="w-4 h-4" />
                            </button>
                        </div>
                    );
                },
            },
            {
                headerName: "Employee Name",
                field: "empId.name",
                minWidth: 190,
                flex: 1.5,
                cellRenderer: (params) => {
                    const payment = params.data;
                    const emp = payment?.empId || {};
                    return (
                        <div className="flex flex-col justify-center leading-tight py-1">
                            <span className="font-bold text-foreground text-xs">{emp.name || "Employee"}</span>
                            <span className="text-[11px] text-muted-foreground mt-0.5">
                                {emp.contact || "N/A"} &bull; {emp.gender || "Employee"}
                            </span>
                        </div>
                    );
                },
            },
            {
                headerName: "Payment Date",
                field: "date",
                width: 135,
                minWidth: 115,
                cellClass: "justify-center text-center text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => {
                    if (!params.value) return "N/A";
                    return new Date(params.value).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    });
                },
            },
            {
                headerName: "Total Days",
                field: "totalPayableDays",
                width: 120,
                minWidth: 95,
                cellClass: "justify-center text-center font-bold text-primary text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `${params.value ?? 0}`,
            },
            {
                headerName: "Rate / Day",
                field: "perDay",
                width: 125,
                minWidth: 105,
                cellClass: "justify-center text-center font-bold text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Gross Salary",
                field: "grossSalary",
                width: 135,
                minWidth: 115,
                cellClass: "justify-center text-center font-semibold text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueGetter: (params) => {
                    const days = Number(params.data?.totalPayableDays || 0);
                    const rate = Number(params.data?.perDay || 0);
                    return Number((days * rate).toFixed(2));
                },
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Adv Deducted",
                field: "advancedAmount",
                width: 140,
                minWidth: 115,
                cellClass: "justify-center text-center font-semibold text-rose-600 dark:text-rose-400 text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Net Paid",
                field: "netPayableAmount",
                width: 135,
                minWidth: 125,
                cellClass: "justify-center text-center font-bold text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => `Rs.${Number(params.value || 0).toLocaleString("en-IN")}`,
            },
            {
                headerName: "Mode",
                field: "paymentMode",
                width: 110,
                minWidth: 100,
                cellClass: "justify-center flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                cellRenderer: (params) => {
                    const mode = params.value || "Cash";
                    const isCash = mode === "Cash";
                    const isOnline = mode === "Online";
                    return (
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold select-none ${isCash
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                                    : isOnline
                                        ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25"
                                        : "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25"
                                }`}
                        >
                            <span
                                className={`size-1.5 rounded-full ${isCash ? "bg-emerald-500" : isOnline ? "bg-blue-500" : "bg-purple-500"
                                    }`}
                            />
                            <span>{mode}</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Disbursed By",
                field: "createdBy.name",
                width: 135,
                minWidth: 120,
                cellClass: "text-xs font-semibold truncate flex items-center",
                headerClass: "font-bold text-xs",
                valueGetter: (params) => params.data?.createdBy?.name || "Admin",
            },
        ],
        [handleEditPayment, handleDownloadPdf]
    );

    const yearOptions = useMemo(() => getYearOptions(), []);
    const currentRowCount = activeTab === "pending" ? pendingEmployees.length : paidPayments.length;

    // Reset to current month
    const handleReset = () => {
        setSelectedYear(currentYearStr);
        setSelectedMonthIndex(currentMonthIndexStr);
        setSearchText("");
        if (activeTab === "pending" && pendingGridRef.current?.setQuickFilter) {
            pendingGridRef.current.setQuickFilter("");
        }
        if (activeTab === "paid" && paidGridRef.current?.setQuickFilter) {
            paidGridRef.current.setQuickFilter("");
        }
        toast.info("Reset to current month");
    };

    // Handle search input change → push to active grid
    const handleSearchChange = (e) => {
        const val = e.target.value;
        setSearchText(val);
        if (activeTab === "pending" && pendingGridRef.current?.setQuickFilter) {
            pendingGridRef.current.setQuickFilter(val);
        }
        if (activeTab === "paid" && paidGridRef.current?.setQuickFilter) {
            paidGridRef.current.setQuickFilter(val);
        }
    };

    // Export-only toolbar action (title + onRefresh handled by AgGridTable)
    const exportToolbarAction = (
        <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={isExporting || currentRowCount === 0}
            className="h-9 px-3 rounded-lg border-border bg-card hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            title="Export to Excel Spreadsheet"
        >
            {isExporting ? (
                <CgSpinner className="w-4 h-4 animate-spin text-primary" />
            ) : (
                <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
            )}
            <span>Export Excel</span>
        </Button>
    );

    // Filter row: search + month-year + reset
    const filterRow = (
        <div className="flex flex-wrap items-center gap-2.5 px-0 py-1">
            {/* Search input */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
                <HiOutlineMagnifyingGlass className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                <input
                    type="text"
                    placeholder={activeTab === "pending" ? "Search by employee name, contact..." : "Search by name, mode, disbursal..."}
                    value={searchText}
                    onChange={handleSearchChange}
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-ring focus:ring-1 focus:ring-ring transition-colors"
                />
            </div>

            {/* Month stepper */}
            <div className="flex items-center rounded-lg border border-border bg-card shadow-2xs p-0.5">
                <button
                    type="button"
                    onClick={() => handleStepMonth(-1)}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    title="Previous Month"
                >
                    <HiOutlineChevronLeft className="w-4 h-4" />
                </button>
                <div className="px-3 text-xs font-bold text-foreground tracking-wide select-none min-w-[120px] text-center">
                    {formatMonthLabel(activePaymentMonth)}
                </div>
                <button
                    type="button"
                    onClick={() => handleStepMonth(1)}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                    title="Next Month"
                >
                    <HiOutlineChevronRight className="w-4 h-4" />
                </button>
            </div>

            {/* Month select — desktop only */}
            <div className="hidden sm:block">
                <Select value={selectedMonthIndex} onValueChange={setSelectedMonthIndex}>
                    <SelectTrigger className="w-[125px] h-9 text-xs">
                        <SelectValue placeholder="Month" />
                    </SelectTrigger>
                    <SelectContent>
                        {MONTHS_LIST.map((m) => (
                            <SelectItem key={m.value} value={m.value} className="text-xs">{m.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {/* Year select — desktop only */}
            <div className="hidden sm:block">
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger className="w-[90px] h-9 text-xs">
                        <SelectValue placeholder="Year" />
                    </SelectTrigger>
                    <SelectContent>
                        {yearOptions.map((y) => (
                            <SelectItem key={y.value} value={y.value} className="text-xs">{y.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {/* Apply / Refresh */}
            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchPayrollData(activePaymentMonth)}
                disabled={isLoading}
                className="h-9 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
            >
                <HiOutlineArrowPath className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
            </Button>

            {/* Reset */}
            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReset}
                className="h-9 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
                title="Reset to current month"
            >
                <span>Reset</span>
            </Button>
        </div>
    );

    return (
        <div className="w-full space-y-4 p-1 pb-10">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                        <HiOutlineBanknotes className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2 flex-wrap">
                            <span>Employee Payroll</span>
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border/60">
                                {formatMonthLabel(activePaymentMonth)}
                            </span>
                        </h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Process monthly payroll, advance deductions, and generate official ERP salary slips.
                        </p>
                    </div>
                </div>
            </div>

            {/* KPI Cards — Matching Attendance & Employee styles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-border transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Staff</span>
                        <div className="w-7 h-7 rounded-lg bg-slate-500/10 flex items-center justify-center">
                            <HiOutlineUsers className="w-4 h-4 text-slate-500" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-foreground">{summaryStats.totalEmployees}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Active employees</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-amber-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Pending Payout</span>
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                            <HiOutlineClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
                        Rs. {summaryStats.totalPendingAmount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{summaryStats.totalPendingCount} pending employees</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-emerald-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Paid Disbursed</span>
                        <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                            <HiOutlineCheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                        Rs. {summaryStats.totalPaidAmount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{summaryStats.totalPaidCount} processed payments</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-primary/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Gross Salary</span>
                        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                            <HiOutlineBanknotes className="w-4 h-4 text-primary" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-foreground">
                        Rs. {summaryStats.totalGrossSalary.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Before deductions</div>
                </div>
            </div>

            {/* Tabs Row */}
            <div className="border-b border-border">
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => setActiveTab("pending")}
                        className={`flex items-center gap-2 px-1 pb-3 pt-1 text-sm font-semibold border-b-2 transition-all cursor-pointer mr-3 ${activeTab === "pending"
                                ? "border-primary text-primary"
                                : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineClock className="size-4" />
                        <span>Pending Salary</span>
                        <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === "pending"
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-muted text-muted-foreground"
                                }`}
                        >
                            {pendingEmployees.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab("paid")}
                        className={`flex items-center gap-2 px-1 pb-3 pt-1 text-sm font-semibold border-b-2 transition-all cursor-pointer ${activeTab === "paid"
                                ? "border-primary text-primary"
                                : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineCheckCircle className="size-4" />
                        <span>Paid Salary</span>
                        <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === "paid"
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-muted text-muted-foreground"
                                }`}
                        >
                            {paidPayments.length}
                        </span>
                    </button>
                </div>
            </div>

            {/* Filter Row (Search, month/year steppers, apply, reset) */}
            {filterRow}

            {/* Tab Content: AG Grid Tables */}
            {activeTab === "pending" ? (
                <AgGridTable
                    ref={pendingGridRef}
                    title={`Pending Salaries — ${formatMonthLabel(activePaymentMonth)}`}
                    rowData={pendingEmployees}
                    columnDefs={pendingColumnDefs}
                    isLoading={isLoading}
                    onRefresh={() => fetchPayrollData(activePaymentMonth)}
                    enableSearch={false}
                    enableExport={false}
                    height="calc(100vh - 360px)"
                    noRowsMessage={`No pending salary records found for ${formatMonthLabel(activePaymentMonth)}.`}
                    toolbarActions={exportToolbarAction}
                />
            ) : (
                <AgGridTable
                    ref={paidGridRef}
                    title={`Paid Salaries — ${formatMonthLabel(activePaymentMonth)}`}
                    rowData={paidPayments}
                    columnDefs={paidColumnDefs}
                    isLoading={isLoading}
                    onRefresh={() => fetchPayrollData(activePaymentMonth)}
                    enableSearch={false}
                    enableExport={false}
                    height="calc(100vh - 360px)"
                    noRowsMessage={`No paid salary records found for ${formatMonthLabel(activePaymentMonth)}.`}
                    toolbarActions={exportToolbarAction}
                />
            )}

            {/* 1. Generate Salary Slip Preview Modal */}
            <SalarySlipModal
                isOpen={Boolean(previewSlipTarget)}
                onClose={() => setPreviewSlipTarget(null)}
                employeeData={previewSlipTarget}
                onProceedToPay={(emp) => {
                    setPreviewSlipTarget(null);
                    setPaySalaryTarget(emp);
                }}
            />

            {/* 2. Process / Disburse Salary Payment Modal */}
            <PaySalaryModal
                isOpen={Boolean(paySalaryTarget)}
                onClose={() => setPaySalaryTarget(null)}
                employeeData={paySalaryTarget}
                onPaymentSuccess={handlePaymentSuccess}
            />

            {/* 3. Edit Paid Salary Record Modal */}
            <EditPaymentModal
                isOpen={Boolean(editPaymentTarget)}
                onClose={() => setEditPaymentTarget(null)}
                paymentRecord={editPaymentTarget}
                onUpdateSuccess={handleUpdatePaymentSuccess}
            />

            {/* 4. Delete Payment Confirmation Alert Dialog */}
            <AlertDialog
                open={Boolean(deletePaymentTarget)}
                onOpenChange={(open) => !open && setDeletePaymentTarget(null)}
            >
                <AlertDialogContent className="border border-border bg-card">
                    <AlertDialogHeader>
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-full bg-red-100 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                                <HiOutlineExclamationTriangle className="size-5" />
                            </div>
                            <AlertDialogTitle className="text-foreground font-bold">
                                Delete & Revert Salary Payment?
                            </AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="text-xs text-muted-foreground space-y-2 pt-1">
                            <span>
                                Are you sure you want to delete the paid salary record for{" "}
                                <strong className="text-foreground">
                                    {deletePaymentTarget?.empId?.name || "this employee"}
                                </strong>{" "}
                                for <strong className="text-foreground">{deletePaymentTarget?.paymentMonth}</strong>?
                            </span>
                            <span className="block bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 p-2.5 rounded-md mt-2">
                                <strong>Important:</strong> Deleting this payment will automatically refund Rs.{" "}
                                {Number(deletePaymentTarget?.netPayableAmount || 0).toLocaleString("en-IN")} back to
                                the account ledger, restore deducted advances to the employee profile, and move the
                                employee back to the <strong>Pending</strong> tab.
                            </span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex flex-row items-center justify-end gap-2">
                        <AlertDialogCancel disabled={isDeleting} className="cursor-pointer text-xs h-9">
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            disabled={isDeleting}
                            className="cursor-pointer text-xs h-9 bg-rose-600 hover:bg-rose-700 text-white font-semibold gap-1.5"
                        >
                            {isDeleting ? (
                                <>
                                    <CgSpinner className="size-4 animate-spin" />
                                    <span>Deleting...</span>
                                </>
                            ) : (
                                <>
                                    <HiOutlineTrash className="size-4" />
                                    <span>Confirm Delete</span>
                                </>
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default PayrollPage;
