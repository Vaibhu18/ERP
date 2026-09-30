import { useState, useMemo } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineCheck, } from "react-icons/hi2";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { paymentService } from "../payroll.service";
import { errorFormatter } from "@/utils/errorFormatter";
import { formatMonthLabel } from "../utils/salarySlipPdf";

import { FormLabel } from "@/components/form/Field";
const PaySalaryForm = ({ employeeData, onClose, onPaymentSuccess }) => {
    const today = useMemo(() => new Date(), []);
    const todayStr = useMemo(
        () =>
            `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
        [today]
    );

    const [paymentDate, setPaymentDate] = useState(todayStr);
    const [totalPayableDays, setTotalPayableDays] = useState(() =>
        Number(
            employeeData.totalPayableDays ??
            (Number(employeeData.fullDays || 0) + Number(employeeData.halfDays || 0) * 0.5)
        )
    );
    const [perDay, setPerDay] = useState(() => Number(employeeData.perDay || 0));
    const [advancedAmount, setAdvancedAmount] = useState(() => Number(employeeData.advancedAmount || 0));
    const [paymentMode, setPaymentMode] = useState("Cash");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const empId = employeeData._id || employeeData.id;
    const empName = employeeData.name || "Employee";
    const paymentMonth = employeeData.paymentMonth || "";
    const standingAdvance = Number(employeeData.standingAdvance || employeeData.advancedAmount || 0);

    const grossSalary = Number((Number(totalPayableDays || 0) * Number(perDay || 0)).toFixed(2));
    const netPayableAmount = Number(Math.max(0, grossSalary - Number(advancedAmount || 0)).toFixed(2));

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!empId) {
            toast.error("Employee identifier is missing");
            return;
        }

        if (!paymentDate) {
            toast.error("Payment date is required");
            return;
        }

        if (Number(totalPayableDays) < 0 || Number(totalPayableDays) > 31) {
            toast.error("Total payable days must be between 0 and 31");
            return;
        }

        if (Number(totalPayableDays) % 0.5 !== 0) {
            toast.error("Total payable days must be a whole or half day (e.g. 24 or 24.5)");
            return;
        }

        if (Number(perDay) < 0) {
            toast.error("Daily rate cannot be negative");
            return;
        }

        if (Number(advancedAmount) < 0) {
            toast.error("Advance deduction cannot be negative");
            return;
        }

        if (Number(advancedAmount) > standingAdvance) {
            toast.error(`Advance deduction cannot exceed standing advance (Rs. ${standingAdvance.toLocaleString("en-IN")})`);
            return;
        }

        if (Number(advancedAmount) > grossSalary) {
            toast.error(`Advance deduction cannot exceed gross salary (Rs. ${grossSalary.toLocaleString("en-IN")})`);
            return;
        }

        setIsSubmitting(true);
        try {
            const payload = {
                empId,
                date: paymentDate,
                paymentMonth,
                totalPayableDays: Number(totalPayableDays),
                perDay: Number(perDay),
                advancedAmount: Number(advancedAmount),
                netPayableAmount: Number(netPayableAmount),
                paymentMode,
            };

            await paymentService.addPayment(payload);

            toast.success("Salary Disbursed Successfully", {
                description: `Payment of Rs. ${netPayableAmount.toLocaleString("en-IN")} recorded for ${empName}.`,
                style: { color: "#16a34a" },
            });

            onPaymentSuccess?.();
            onClose();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Payment Failed", {
                description: message,
                style: { color: "#dc2626" },
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-3.5 py-1 text-xs">
            {/* Employee & Month Info Summary */}
            <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5 flex items-center justify-between">
                <div>
                    <span className="text-[11px] text-muted-foreground block">Employee</span>
                    <span className="font-bold text-foreground">{empName}</span>
                </div>
                <div className="text-right">
                    <span className="text-[11px] text-muted-foreground block">Period</span>
                    <span className="font-semibold text-primary">{formatMonthLabel(paymentMonth)}</span>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                {/* Payment Date */}
                <div>
                    <FormLabel required>
                        Payment Date
                    </FormLabel>
                    <Input
                        type="date"
                        required
                        value={paymentDate}
                        max={todayStr}
                        onChange={(e) => setPaymentDate(e.target.value)}
                    />
                </div>

                {/* Payment Mode */}
                <div>
                    <FormLabel required>
                        Payment Mode
                    </FormLabel>
                    <Select value={paymentMode} onValueChange={setPaymentMode}>
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Mode" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="Cash" className="text-xs">Cash</SelectItem>
                            <SelectItem value="Online" className="text-xs">Online / UPI / NEFT</SelectItem>
                            <SelectItem value="Cheque" className="text-xs">Cheque</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                {/* Total Payable Days */}
                <div>
                    <FormLabel required>
                        Total Payable Days
                    </FormLabel>
                    <Input
                        type="text"
                        min="0"
                        max="31"
                        required
                        value={totalPayableDays}
                        onChange={(e) => setTotalPayableDays(e.target.value)}
                    />
                </div>

                {/* Rate / Day */}
                <div>
                    <FormLabel required>
                        Rate / Day (Rs.)
                    </FormLabel>
                    <Input
                        type="text"
                        min="0"
                        required
                        value={perDay}
                        onChange={(e) => setPerDay(e.target.value)}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                {/* Gross Salary (Computed) */}
                <div>
                    <FormLabel className="text-muted-foreground">
                        Gross Salary (Rs.)
                    </FormLabel>
                    <div className="flex h-10 items-center rounded-lg border border-input bg-muted/40 px-3 text-sm font-semibold text-foreground">
                        Rs. {grossSalary.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </div>
                </div>

                {/* Advance Deduction */}
                <div>
                    <div className="flex items-center justify-between mb-1">
                        <FormLabel required className="mb-0">
                            Advance Deduct
                        </FormLabel>
                        <span className="text-[10px] text-muted-foreground">
                            Bal: Rs.{standingAdvance.toLocaleString("en-IN")}
                        </span>
                    </div>
                    <Input
                        type="text"
                        min="0"
                        max={Math.min(standingAdvance, grossSalary)}
                        required
                        value={advancedAmount}
                        onChange={(e) => setAdvancedAmount(e.target.value)}
                        className="font-semibold text-rose-600 dark:text-rose-400"
                    />
                </div>
            </div>

            {/* Net Payable Highlight Card */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between">
                <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                        Net Disbursed Amount
                    </span>
                    <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                        Debited from company balance
                    </span>
                </div>
                <div className="text-right">
                    <span className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                        Rs. {netPayableAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </span>
                </div>
            </div>

            <DialogFooter className="pt-2 border-t border-border/60 gap-2">
                <Button
                    type="button"
                    variant="outline"
                    disabled={isSubmitting}
                    onClick={onClose}
                    className="cursor-pointer px-4"
                >
                    Cancel
                </Button>
                <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="cursor-pointer px-4"
                >
                    {isSubmitting ? (
                        <>
                            <CgSpinner className="size-4 animate-spin" />
                            <span>Processing...</span>
                        </>
                    ) : (
                        <>
                            <HiOutlineCheck className="size-4" />
                            <span>Confirm & Pay Salary</span>
                        </>
                    )}
                </Button>
            </DialogFooter>
        </form>
    );
};

export const PaySalaryModal = ({
    isOpen,
    onClose,
    employeeData,
    onPaymentSuccess,
}) => {
    if (!employeeData) return null;

    const empName = employeeData.name || "Employee";
    const paymentMonth = employeeData.paymentMonth || "";

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="w-[95vw] sm:max-w-md border border-border bg-card">
                <DialogHeader className="border-b border-border/80 pb-3">
                    <div>
                            <DialogTitle className="text-base font-semibold text-foreground">
                                Disburse Salary Payment
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                {empName} &bull; {formatMonthLabel(paymentMonth)}
                            </DialogDescription>
                    </div>
                </DialogHeader>

                {isOpen && (
                    <PaySalaryForm
                        key={employeeData._id || employeeData.id || "pay-form"}
                        employeeData={employeeData}
                        onClose={onClose}
                        onPaymentSuccess={onPaymentSuccess}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
};
