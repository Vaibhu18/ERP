import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineCheck } from "react-icons/hi2";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FormLabel } from "@/components/form/Field";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import { errorFormatter } from "@/utils/errorFormatter";
import { scrapCleaningService } from "../scrapCleaning.service";
import { BALANCE_TONE_CLASSES, describeBalance, round2, toDateInput, todayISO } from "../utils";

const PaymentForm = ({ payment, teams, defaultTeamId, onClose, onSaved }) => {
    const paymentId = payment?._id;
    const originalTeamId = payment?.teamId?._id || payment?.teamId || "";
    const originalReceiverId = payment?.receivedBy?._id || payment?.receivedBy || "";

    const [teamId, setTeamId] = useState(originalTeamId || defaultTeamId || "");
    const [date, setDate] = useState(payment ? toDateInput(payment.date) : todayISO());
    const [amount, setAmount] = useState(payment?.amount ?? "");
    const [paymentMode, setPaymentMode] = useState(payment?.paymentMode || "Cash");
    const [receivedBy, setReceivedBy] = useState(originalReceiverId);
    const [remark, setRemark] = useState(payment?.remark || "");
    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const team = teams.find((t) => t._id === teamId) || null;
    const teamOptions = teams.filter((t) => t.isActive || t._id === teamId);

    // Balance before this payment (an edited payment is already counted in the team balance)
    const balanceBefore = round2(Number(team?.balance || 0) + (paymentId && teamId === originalTeamId ? Number(payment.amount || 0) : 0));
    const balanceAfter = round2(balanceBefore - Number(amount || 0));
    const before = describeBalance(balanceBefore);
    const after = describeBalance(balanceAfter);

    const receiverOptions = useMemo(() => {
        const members = (team?.members || []).map((m) => ({ id: m._id, name: m.name, code: m.employeeCode }));
        // Keep the original receiver selectable even if they have left the team since
        if (paymentId && teamId === originalTeamId && originalReceiverId && !members.some((m) => m.id === originalReceiverId)) {
            members.push({ id: originalReceiverId, name: payment.receivedBy?.name || payment.receivedByName || "Former member" });
        }
        return members;
    }, [team, paymentId, teamId, originalTeamId, originalReceiverId, payment]);

    const clearError = (field) => setErrors((prev) => ({ ...prev, [field]: undefined }));

    const handleTeamChange = (value) => {
        setTeamId(value);
        const next = teams.find((t) => t._id === value);
        // Keep the receiver only if they are on the newly selected team
        if (!next?.members?.some((m) => m._id === receivedBy)) setReceivedBy("");
        clearError("teamId");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const nextErrors = {};
        if (!teamId) nextErrors.teamId = "Select a cleaning team.";
        if (!date) nextErrors.date = "Payment date is required.";
        else if (date > todayISO()) nextErrors.date = "Payment date cannot be in the future.";
        if (!(Number(amount) > 0)) nextErrors.amount = "Enter the amount paid.";
        else if (!/^\d+(\.\d{1,2})?$/.test(String(amount))) nextErrors.amount = "Amount can have at most 2 decimal places.";
        if (!receivedBy) nextErrors.receivedBy = "Select who took the money.";
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setIsSubmitting(true);
        try {
            const payload = { teamId, date, amount: Number(amount), paymentMode, receivedBy, remark: remark.trim() };
            if (paymentId) await scrapCleaningService.updatePayment(paymentId, payload);
            else await scrapCleaningService.addPayment(payload);
            toast.success(paymentId ? "Payment updated" : "Payment recorded", {
                description: `${formatINR(amount)} paid to ${team?.name}. ${after.label === "Settled" ? "Nothing due." : `Now ${after.text}.`}`,
            });
            onSaved?.();
            onClose();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Payment failed", { description: message });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5 py-1">
            <div>
                <FormLabel required>Cleaning team</FormLabel>
                <Select value={teamId} onValueChange={handleTeamChange}>
                    <SelectTrigger className="w-full" aria-invalid={Boolean(errors.teamId)}>
                        <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                        {teamOptions.map((t) => (
                            <SelectItem key={t._id} value={t._id} className="text-xs">
                                {t.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <FieldError>{errors.teamId}</FieldError>
            </div>

            {team && (
                <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 p-2.5 text-xs">
                    <span className="text-muted-foreground">{paymentId ? "Balance before this payment" : "Current balance"}</span>
                    <span className={cn("font-bold tabular-nums", BALANCE_TONE_CLASSES[before.tone])}>{before.text}</span>
                </div>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <FormLabel required htmlFor="pay-date">Payment date</FormLabel>
                    <Input
                        id="pay-date"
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
                    <FormLabel required>Payment mode</FormLabel>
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
                <div>
                    <div className="flex items-center justify-between">
                        <FormLabel required htmlFor="pay-amount">Amount (₹)</FormLabel>
                        {before.label === "Payable" && Number(amount) !== before.amount && (
                            <button
                                type="button"
                                onClick={() => {
                                    setAmount(String(before.amount));
                                    clearError("amount");
                                }}
                                className="mb-1.5 cursor-pointer text-[11px] font-semibold text-primary hover:underline"
                            >
                                Pay full due
                            </button>
                        )}
                    </div>
                    <Input
                        id="pay-amount"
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
                    <FormLabel required>Received by</FormLabel>
                    <Select
                        value={receivedBy}
                        onValueChange={(v) => {
                            setReceivedBy(v);
                            clearError("receivedBy");
                        }}
                        disabled={!team}
                    >
                        <SelectTrigger className="w-full" aria-invalid={Boolean(errors.receivedBy)}>
                            <SelectValue placeholder={team ? "Who took the money" : "Select team first"} />
                        </SelectTrigger>
                        <SelectContent>
                            {receiverOptions.map((m) => (
                                <SelectItem key={m.id} value={m.id} className="text-xs">
                                    {m.name}
                                    {m.code ? ` (${m.code})` : ""}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FieldError>{errors.receivedBy}</FieldError>
                </div>
            </div>

            {team && Number(amount) > 0 && (
                <div
                    className={cn(
                        "flex items-center justify-between rounded-lg border p-3",
                        after.tone === "info"
                            ? "border-blue-500/30 bg-blue-500/10"
                            : after.tone === "warning"
                              ? "border-amber-500/30 bg-amber-500/10"
                              : "border-emerald-500/30 bg-emerald-500/10",
                    )}
                >
                    <div>
                        <span className="block text-[10px] font-bold tracking-wider uppercase">After this payment</span>
                        <span className="text-[11px] text-muted-foreground">
                            {after.label === "Advance"
                                ? "Paid ahead: adjusted against the team's next work"
                                : after.label === "Payable"
                                  ? "Still to be paid to the team"
                                  : "Team fully settled"}
                        </span>
                    </div>
                    <span className={cn("text-lg font-black tabular-nums", BALANCE_TONE_CLASSES[after.tone])}>
                        {after.label === "Settled" ? formatINR(0) : `${formatINR(after.amount)} ${after.label.toLowerCase()}`}
                    </span>
                </div>
            )}

            <div>
                <FormLabel htmlFor="pay-remark">Remark</FormLabel>
                <Textarea id="pay-remark" value={remark} maxLength={200} onChange={(e) => setRemark(e.target.value)} className="min-h-14" />
                <FieldHint>Debited from the account and recorded in Transactions.</FieldHint>
            </div>

            <DialogFooter className="gap-2 border-t border-border/60 pt-3">
                <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose} className="cursor-pointer px-4">
                    Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                    {isSubmitting ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineCheck className="size-4" />}
                    <span>{paymentId ? "Save Changes" : "Confirm & Pay"}</span>
                </Button>
            </DialogFooter>
        </form>
    );
};

/** Pay a cleaning team (or edit a payment). Any amount is allowed: less leaves a due, more becomes advance. */
export const TeamPaymentModal = ({ isOpen, onClose, payment, teams = [], defaultTeamId, onSaved }) => (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-[95vw] border border-border bg-card sm:max-w-md">
            <DialogHeader className="border-b border-border/80 pb-3">
                <DialogTitle className="text-base font-semibold text-foreground">
                    {payment ? "Edit Team Payment" : "Pay Cleaning Team"}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    Pay what is due, part of it, or more as an advance.
                </DialogDescription>
            </DialogHeader>
            {isOpen && (
                <PaymentForm
                    key={payment?._id || `new-${defaultTeamId || ""}`}
                    payment={payment}
                    teams={teams}
                    defaultTeamId={defaultTeamId}
                    onClose={onClose}
                    onSaved={onSaved}
                />
            )}
        </DialogContent>
    </Dialog>
);
