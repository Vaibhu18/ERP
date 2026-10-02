import { useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineArrowDownTray, HiOutlineBanknotes } from "react-icons/hi2";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FormLabel } from "@/components/form/Field";
import { formatINR } from "@/utils/format";
import { errorFormatter } from "@/utils/errorFormatter";
import { todayISO } from "@/features/scrap-cleaning/utils";
import { useEmployee } from "../employeeContext";

// Wording and rules of the two directions: money going out to the employee, and money coming back
const MODES = {
    give: {
        title: "Give Advance",
        description: "Money paid to an employee ahead of salary. It is deducted from the account and recovered later.",
        dateLabel: "Advance date",
        modeLabel: "Paid by",
        amountLabel: "Advance amount (₹)",
        amountError: "Enter the advance amount.",
        remarkPlaceholder: "Reason for the advance (optional)",
        hint: "Added to the employee's advance, debited from the account, added to the receivable and recorded in Transactions.",
        submit: "Give Advance",
        toast: (amount, name) => `${formatINR(amount)} given to ${name}.`,
        failure: "Could not give advance",
        Icon: HiOutlineBanknotes,
    },
    receive: {
        title: "Receive Advance",
        description: "The employee pays back some or all of their advance. The money goes into the account.",
        dateLabel: "Received on",
        modeLabel: "Received by",
        amountLabel: "Amount received (₹)",
        amountError: "Enter the amount received.",
        remarkPlaceholder: "Note (optional)",
        hint: "Reduces the employee's advance and the receivable, adds the money to the account and records it in Transactions.",
        submit: "Receive Advance",
        toast: (amount, name) => `${formatINR(amount)} received from ${name}.`,
        failure: "Could not receive advance",
        Icon: HiOutlineArrowDownTray,
    },
};

const AdvanceForm = ({ mode, employee: initialEmployee, onClose, onSaved }) => {
    const { employees, giveAdvance, receiveAdvance } = useEmployee();
    const cfg = MODES[mode];
    const isReceive = mode === "receive";

    const [employeeId, setEmployeeId] = useState(initialEmployee?._id || initialEmployee?.id || "");
    const [date, setDate] = useState(todayISO());
    const [amount, setAmount] = useState("");
    const [paymentMode, setPaymentMode] = useState("Cash");
    const [remark, setRemark] = useState("");
    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    // The list holds the live advance balance, so use it rather than the (possibly stale) row that opened the dialog
    const employee = employees.find((e) => (e._id || e.id) === employeeId) || initialEmployee || null;
    const isLocked = Boolean(initialEmployee);
    // Anyone active can be lent to; only employees who owe something can pay back
    const choices = employees.filter((e) => (isReceive ? Number(e.advancedAmount || 0) > 0 : e.isActive !== false));

    // What the employee already owes, shown only when there is something outstanding
    const activeAdvance = Number(employee?.advancedAmount || 0);
    const clearError = (field) => setErrors((prev) => ({ ...prev, [field]: undefined }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        const nextErrors = {};
        if (!employeeId) nextErrors.employeeId = "Select an employee.";
        if (!date) nextErrors.date = "Date is required.";
        else if (date > todayISO()) nextErrors.date = "Date cannot be in the future.";
        if (!(Number(amount) > 0)) nextErrors.amount = cfg.amountError;
        else if (!/^\d+(\.\d{1,2})?$/.test(String(amount))) nextErrors.amount = "Amount can have at most 2 decimal places.";
        else if (isReceive && Number(amount) > activeAdvance + 0.005) nextErrors.amount = `Cannot be more than the active advance (${formatINR(activeAdvance)}).`;
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setIsSubmitting(true);
        try {
            const submit = isReceive ? receiveAdvance : giveAdvance;
            await submit(employeeId, { date, amount: Number(amount), paymentMode, remark: remark.trim() });
            toast.success(isReceive ? "Advance received" : "Advance given", { description: cfg.toast(amount, employee?.name) });
            onSaved?.();
            onClose();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || cfg.failure, { description: message });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5 py-1">
            <div>
                <FormLabel required>Employee</FormLabel>
                <Select
                    value={employeeId}
                    onValueChange={(value) => {
                        setEmployeeId(value);
                        clearError("employeeId");
                    }}
                    disabled={isLocked}
                >
                    <SelectTrigger className="w-full" aria-invalid={Boolean(errors.employeeId)}>
                        <SelectValue placeholder={isReceive && choices.length === 0 ? "No employee has an advance" : "Select employee"} />
                    </SelectTrigger>
                    <SelectContent>
                        {(isLocked ? [employee] : choices).filter(Boolean).map((e) => (
                            <SelectItem key={e._id || e.id} value={e._id || e.id} className="text-xs">
                                {e.name}
                                {e.employeeCode ? ` (${e.employeeCode})` : ""}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <FieldError>{errors.employeeId}</FieldError>
            </div>

            {activeAdvance > 0 && (
                <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs">
                    <span className="font-semibold text-foreground">Active advance</span>
                    <span className="font-bold tabular-nums text-amber-600 dark:text-amber-400">{formatINR(activeAdvance)}</span>
                </div>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <FormLabel required htmlFor="adv-date">{cfg.dateLabel}</FormLabel>
                    <Input
                        id="adv-date"
                        type="date"
                        value={date}
                        max={todayISO()}
                        onChange={(e) => {
                            setDate(e.target.value);
                            clearError("date");
                        }}
                        aria-invalid={Boolean(errors.date)}
                    />
                    <FieldError>{errors.date}</FieldError>
                </div>
                <div>
                    <FormLabel required>{cfg.modeLabel}</FormLabel>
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

            <div>
                <div className="flex items-center justify-between">
                    <FormLabel required htmlFor="adv-amount">{cfg.amountLabel}</FormLabel>
                    {isReceive && activeAdvance > 0 && Number(amount) !== activeAdvance && (
                        <button
                            type="button"
                            onClick={() => {
                                setAmount(String(activeAdvance));
                                clearError("amount");
                            }}
                            className="mb-1.5 cursor-pointer text-[11px] font-semibold text-primary hover:underline"
                        >
                            Receive full advance
                        </button>
                    )}
                </div>
                <Input
                    id="adv-amount"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => {
                        setAmount(e.target.value);
                        clearError("amount");
                    }}
                    aria-invalid={Boolean(errors.amount)}
                    className="font-semibold"
                />
                <FieldError>{errors.amount}</FieldError>
            </div>

            <div>
                <FormLabel htmlFor="adv-remark">Remark</FormLabel>
                <Textarea id="adv-remark" value={remark} maxLength={200} onChange={(e) => setRemark(e.target.value)} className="min-h-14" placeholder={cfg.remarkPlaceholder} />
                <FieldHint>{cfg.hint}</FieldHint>
            </div>

            <DialogFooter className="gap-2 border-t border-border/60 pt-3">
                <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose} className="cursor-pointer px-4">
                    Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                    {isSubmitting ? <CgSpinner className="size-4 animate-spin" /> : <cfg.Icon className="size-4" />}
                    <span>{cfg.submit}</span>
                </Button>
            </DialogFooter>
        </form>
    );
};

/**
 * Give an employee money ahead of salary (mode "give"), or receive money back from their advance (mode "receive").
 * Pass `employee` to fix the employee, or omit it to choose one.
 */
const GiveAdvanceModal = ({ isOpen, onClose, employee = null, mode = "give", onSaved }) => (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-[95vw] border border-border bg-card sm:max-w-md">
            <DialogHeader className="border-b border-border/80 pb-3">
                <DialogTitle className="text-base font-semibold text-foreground">{MODES[mode].title}</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">{MODES[mode].description}</DialogDescription>
            </DialogHeader>
            {isOpen && <AdvanceForm key={`${mode}-${employee?._id || "pick"}`} mode={mode} employee={employee} onClose={onClose} onSaved={onSaved} />}
        </DialogContent>
    </Dialog>
);

export default GiveAdvanceModal;
