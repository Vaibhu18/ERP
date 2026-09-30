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
const EditPaymentForm = ({ paymentRecord, onClose, onUpdateSuccess }) => {
    const today = useMemo(() => new Date(), []);
    const todayStr = useMemo(
        () => `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
        [today]
    );

    const [paymentDate, setPaymentDate] = useState(() => {
        return paymentRecord?.date
            ? new Date(paymentRecord.date).toISOString().split("T")[0]
            : todayStr;
    });
    const [totalPayableDays, setTotalPayableDays] = useState(() => Number(paymentRecord?.totalPayableDays || 0));
    const [perDay, setPerDay] = useState(() => Number(paymentRecord?.perDay || 0));
    const [advancedAmount, setAdvancedAmount] = useState(() => Number(paymentRecord?.advancedAmount || 0));
    const [paymentMode, setPaymentMode] = useState(() => paymentRecord?.paymentMode || "Cash");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const paymentId = paymentRecord._id || paymentRecord.id;
    const emp = paymentRecord.empId || {};
    const empId = emp._id || emp.id || paymentRecord.empId;
    const empName = emp.name || "Employee";
    const paymentMonth = paymentRecord.paymentMonth || "";

    const grossSalary = Number((Number(totalPayableDays || 0) * Number(perDay || 0)).toFixed(2));
    const netPayableAmount = Number(Math.max(0, grossSalary - Number(advancedAmount || 0)).toFixed(2));

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!paymentId) {
            toast.error("Payment record ID is missing");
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

            await paymentService.updatePayment(paymentId, payload);

            toast.success("Payment Record Updated", {
                description: `Payment details for ${empName} successfully updated.`,
                style: { color: "#16a34a" },
            });

            onUpdateSuccess?.();
            onClose();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Update Failed", {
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
                        type="number"
                        step="0.5"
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
                        type="number"
                        step="0.01"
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
                    <FormLabel required>
                        Advance Deduct (Rs.)
                    </FormLabel>
                    <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max={grossSalary}
                        required
                        value={advancedAmount}
                        onChange={(e) => setAdvancedAmount(e.target.value)}
                        className="font-semibold text-rose-600 dark:text-rose-400"
                    />
                </div>
            </div>

            {/* Net Paid Highlight Card */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between">
                <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                        Updated Net Paid Amount
                    </span>
                    <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                        Adjusted in financial accounts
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
                            <span>Saving...</span>
                        </>
                    ) : (
                        <>
                            <HiOutlineCheck className="size-4" />
                            <span>Update Payment</span>
                        </>
                    )}
                </Button>
            </DialogFooter>
        </form>
    );
};

export const EditPaymentModal = ({
    isOpen,
    onClose,
    paymentRecord,
    onUpdateSuccess,
}) => {
    if (!paymentRecord) return null;

    const emp = paymentRecord.empId || {};
    const empName = emp.name || "Employee";
    const paymentMonth = paymentRecord.paymentMonth || "";

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="w-[95vw] sm:max-w-md border border-border bg-card">
                <DialogHeader className="border-b border-border/80 pb-3">
                    <div>
                            <DialogTitle className="text-base font-semibold text-foreground">
                                Edit Salary Payment Record
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                {empName} &bull; {formatMonthLabel(paymentMonth)}
                            </DialogDescription>
                    </div>
                </DialogHeader>

                {isOpen && (
                    <EditPaymentForm
                        key={paymentRecord._id || paymentRecord.id || "edit-form"}
                        paymentRecord={paymentRecord}
                        onClose={onClose}
                        onUpdateSuccess={onUpdateSuccess}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
};
