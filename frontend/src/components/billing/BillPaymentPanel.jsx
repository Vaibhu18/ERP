import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FieldError, FormLabel } from "@/components/form/Field";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import { BILL_STATUS, describeBalance, previewBill } from "@/utils/partyLedger";
import { PAYMENT_MODES } from "@/validations/constants";

const COPY = {
    SALE: {
        paidLabel: "Amount received now",
        paidVerb: "Received now",
        owesYou: "Party owes you",
        youOwe: "You owe party",
        setOff: "Less: your payable set off",
        extraHint: (amt) => `${amt} extra will be kept as the party's advance (payable).`,
    },
    PURCHASE: {
        paidLabel: "Amount paid now",
        paidVerb: "Paid now",
        owesYou: "Party owes you",
        youOwe: "You owe party",
        setOff: "Less: party's receivable set off",
        extraHint: (amt) => `${amt} extra will be kept as an advance to the party (receivable).`,
    },
};

const Row = ({ label, value, className, strong }) => (
    <div className={cn("flex items-center justify-between gap-3 py-1.5", className)}>
        <span className={cn("text-[13px]", strong ? "font-semibold text-foreground" : "text-muted-foreground")}>{label}</span>
        <span className={cn("text-[13px] tabular-nums", strong ? "font-bold text-foreground" : "font-medium text-foreground")}>{value}</span>
    </div>
);

const balanceText = (signed, copy) => {
    const b = describeBalance(signed);
    if (b.side === "none") return "Nil";
    return `${formatINR(b.amount)} · ${b.side === "receivable" ? copy.owesYou : copy.youOwe}`;
};

/**
 * Payment section of a sale / purchase bill: amount paid now (any part of the bill, or more),
 * payment mode, and a live preview of set-off, due amount and the party's closing balance.
 */
const BillPaymentPanel = ({ kind, party, balanceBefore, total, paid, onPaidChange, mode, onModeChange, paidError, modeError }) => {
    const copy = COPY[kind];
    const preview = previewBill({ kind, balanceBefore, total, paid: Number(paid) || 0 });
    const closing = describeBalance(preview.after);
    const status = BILL_STATUS[preview.status];
    const hasMoney = (Number(paid) || 0) > 0;

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {/* Inputs */}
            <div className="space-y-4">
                <div>
                    <FormLabel htmlFor="paidAmount">{copy.paidLabel} (₹)</FormLabel>
                    <div className="relative">
                        <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm font-semibold text-muted-foreground">₹</span>
                        <Input
                            id="paidAmount"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={paid === 0 ? "0" : paid ?? ""}
                            onChange={(e) => onPaidChange(e.target.value === "" ? "" : Number(e.target.value))}
                            onFocus={(e) => e.target.select()}
                            aria-invalid={Boolean(paidError)}
                            className="pl-7 font-semibold tabular-nums"
                        />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => onPaidChange(preview.netDue)}
                            disabled={!party || total <= 0}
                            className="cursor-pointer rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Full due · {formatINR(preview.netDue)}
                        </button>
                        <button
                            type="button"
                            onClick={() => onPaidChange(0)}
                            className="cursor-pointer rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                        >
                            On credit · ₹0
                        </button>
                    </div>
                    <FieldError>{paidError}</FieldError>
                </div>

                <div>
                    <FormLabel required={hasMoney}>Payment mode</FormLabel>
                    <Select value={hasMoney ? mode || undefined : undefined} onValueChange={onModeChange} disabled={!hasMoney}>
                        <SelectTrigger className="w-full" aria-invalid={Boolean(modeError)}>
                            <SelectValue placeholder={hasMoney ? "Select mode" : "Not needed (credit)"} />
                        </SelectTrigger>
                        <SelectContent>
                            {PAYMENT_MODES.map((m) => (
                                <SelectItem key={m} value={m}>
                                    {m}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FieldError>{modeError}</FieldError>
                </div>
            </div>

            {/* Live settlement preview */}
            <div className="rounded-xl border border-border bg-muted/30 p-4">
                {!party ? (
                    <p className="py-6 text-center text-[13px] text-muted-foreground">Select a party to see their balance and settlement.</p>
                ) : (
                    <>
                        <div className="flex items-center justify-between gap-2 pb-2">
                            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Settlement preview</span>
                            {total > 0 && (
                                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1", status.className)}>{status.label}</span>
                            )}
                        </div>
                        <div className="divide-y divide-border/70">
                            <Row label="Previous balance" value={balanceText(preview.balanceBefore, copy)} />
                            <Row label="This bill" value={formatINR(preview.bill)} />
                            {preview.setOff > 0 && <Row label={copy.setOff} value={`− ${formatINR(preview.setOff)}`} />}
                            <Row label="Net due on this bill" value={formatINR(preview.netDue)} strong />
                            <Row label={copy.paidVerb} value={`− ${formatINR(preview.paid)}`} />
                        </div>
                        <div
                            className={cn(
                                "mt-2 flex items-center justify-between gap-3 rounded-lg px-3 py-2.5",
                                closing.side === "receivable" && "bg-amber-500/10",
                                closing.side === "payable" && "bg-sky-500/10",
                                closing.side === "none" && "bg-emerald-500/10",
                            )}
                        >
                            <span className="text-[13px] font-semibold text-foreground">Closing balance</span>
                            <span className="text-right text-[13px] font-bold tabular-nums text-foreground">
                                {closing.side === "none" ? "Fully settled" : balanceText(preview.after, copy)}
                            </span>
                        </div>
                        {preview.extra > 0 && <p className="mt-2 text-xs text-muted-foreground">{copy.extraHint(formatINR(preview.extra))}</p>}
                    </>
                )}
            </div>
        </div>
    );
};

export default BillPaymentPanel;
