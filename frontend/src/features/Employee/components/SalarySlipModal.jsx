import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
    HiOutlineDocumentText,
    HiOutlineBanknotes,
    HiOutlineArrowDownTray,
} from "react-icons/hi2";
import { generateSalarySlipPdf, formatMonthLabel } from "../utils/salarySlipPdf";
import { BRAND } from "@/config/brand";

export const SalarySlipModal = ({
    isOpen,
    onClose,
    employeeData,
    onProceedToPay,
}) => {
    if (!employeeData) return null;

    const emp = employeeData.empId && typeof employeeData.empId === "object" ? employeeData.empId : employeeData;
    const empName = emp.name || employeeData.name || "Employee";
    const empContact = emp.contact || employeeData.contact || "-";
    const empGender = emp.gender || employeeData.gender || "-";
    const paymentMonth = employeeData.paymentMonth || "";
    const totalPayableDays = Number(employeeData.totalPayableDays ?? (Number(employeeData.fullDays || 0) + Number(employeeData.halfDays || 0) * 0.5));
    const perDay = Number(employeeData.perDay || emp.perDay || 0);
    const grossSalary = Number(employeeData.grossSalary ?? (totalPayableDays * perDay));
    const advanceDeducted = Number(employeeData.advancedAmount || 0);
    const standingAdvance = Number(employeeData.standingAdvance || emp.advancedAmount || 0);
    const netPayable = Number(employeeData.netPayableAmount ?? Math.max(0, grossSalary - advanceDeducted));

    const handleDownload = () => {
        generateSalarySlipPdf(employeeData);
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="w-[95vw] sm:max-w-lg border border-border bg-card">
                <DialogHeader className="border-b border-border/80 pb-3">
                    <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <HiOutlineDocumentText className="size-4.5" />
                        </div>
                        <div>
                            <DialogTitle className="text-base font-bold text-foreground">
                                Salary Slip Preview
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                {formatMonthLabel(paymentMonth)} &bull; {BRAND.name}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="space-y-4 py-2 text-xs">
                    {/* Employee Profile Strip */}
                    <div className="rounded-lg border border-border/70 bg-muted/20 p-3 grid grid-cols-2 gap-2">
                        <div>
                            <span className="text-muted-foreground block text-[11px]">Employee Name</span>
                            <span className="font-bold text-foreground text-xs">{empName}</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block text-[11px]">Contact Number</span>
                            <span className="font-semibold text-foreground text-xs">{empContact}</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block text-[11px]">Gender / Role</span>
                            <span className="font-medium text-foreground text-xs">{empGender}</span>
                        </div>
                        <div>
                            <span className="text-muted-foreground block text-[11px]">Payment Month</span>
                            <span className="font-semibold text-primary text-xs">{formatMonthLabel(paymentMonth)}</span>
                        </div>
                    </div>

                    {/* Attendance & Calculation Table */}
                    <div className="rounded-lg border border-border/80 overflow-hidden">
                        <div className="bg-muted/40 px-3 py-2 border-b border-border/80 font-bold text-foreground flex justify-between">
                            <span>Attendance & Earnings</span>
                            <span>Amount</span>
                        </div>
                        <div className="divide-y divide-border/60">
                            <div className="flex justify-between px-3 py-2 text-foreground">
                                <span className="text-muted-foreground">Total Payable Days</span>
                                <span className="font-semibold">{totalPayableDays} Days</span>
                            </div>
                            <div className="flex justify-between px-3 py-2 text-foreground">
                                <span className="text-muted-foreground">Rate / Day</span>
                                <span className="font-semibold">Rs. {perDay.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex justify-between px-3 py-2 text-foreground bg-primary/[0.03]">
                                <span className="font-semibold">Gross Salary</span>
                                <span className="font-bold text-foreground">Rs. {grossSalary.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex justify-between px-3 py-2 text-foreground">
                                <span className="text-muted-foreground">Standing Advance</span>
                                <span>Rs. {standingAdvance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex justify-between px-3 py-2 text-rose-600 dark:text-rose-400">
                                <span>Advance Deducted</span>
                                <span className="font-semibold">- Rs. {advanceDeducted.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                            </div>
                        </div>

                        {/* Net Pay Box */}
                        <div className="bg-emerald-500/10 border-t border-emerald-500/25 px-3 py-2.5 flex justify-between items-center">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300 text-xs uppercase tracking-wide">
                                Net Payable Salary
                            </span>
                            <span className="font-extrabold text-emerald-700 dark:text-emerald-400 text-sm">
                                Rs. {netPayable.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </span>
                        </div>
                    </div>
                </div>

                <DialogFooter className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-border/60">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDownload}
                        className="w-full sm:w-auto h-9 gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                        <HiOutlineArrowDownTray className="size-4" />
                        <span>Download PDF</span>
                    </Button>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                            className="flex-1 sm:flex-none h-9 text-xs cursor-pointer"
                        >
                            Close
                        </Button>

                        {onProceedToPay && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => onProceedToPay(employeeData)}
                                className="flex-1 sm:flex-none h-9 gap-1.5 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer active:scale-98"
                            >
                                <HiOutlineBanknotes className="size-4" />
                                <span>Proceed to Pay</span>
                            </Button>
                        )}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
