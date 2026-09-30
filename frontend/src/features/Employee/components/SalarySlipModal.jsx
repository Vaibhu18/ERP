import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineArrowDownTray, HiOutlineBanknotes } from "react-icons/hi2";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import { preloadPdf } from "@/lib/pdf/download";
import { buildSalarySlip, downloadSalarySlip, loadSalarySlipDocument } from "../utils/salarySlip";

const Detail = ({ label, value, className }) =>
    value ? (
        <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">{label}</dt>
            <dd className={cn("truncate text-[13px] font-medium text-foreground", className)}>{value}</dd>
        </div>
    ) : null;

const Line = ({ label, hint, value, className }) => (
    <div className="flex items-start justify-between gap-3 px-3 py-2">
        <div className="min-w-0">
            <p className="text-[13px] text-foreground">{label}</p>
            {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
        </div>
        <span className={cn("shrink-0 text-[13px] font-semibold tabular-nums text-foreground", className)}>{value}</span>
    </div>
);

/** On-screen salary slip (same data as the PDF) with Download and, for pending rows, Proceed to Pay. */
export const SalarySlipModal = ({ isOpen, onClose, employeeData, onProceedToPay }) => {
    const [isDownloading, setIsDownloading] = useState(false);
    const slip = useMemo(() => buildSalarySlip(employeeData), [employeeData]);

    // Warm up the PDF engine while the user reads the preview
    useEffect(() => {
        if (isOpen) preloadPdf(loadSalarySlipDocument);
    }, [isOpen]);

    if (!slip) return null;
    const { employee, attendance, earnings, deductions, advance } = slip;

    const handleDownload = async () => {
        setIsDownloading(true);
        try {
            await downloadSalarySlip(employeeData);
        } catch (err) {
            console.error("Salary slip PDF failed:", err);
            toast.error("PDF download failed", { description: "Could not render the salary slip. Please try again." });
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[92vh] w-[calc(100vw-1.5rem)] flex-col gap-0 p-0 sm:max-w-xl">
                <DialogHeader className="border-b border-border px-5 py-4 text-left">
                    <div className="flex items-start justify-between gap-3 pr-6">
                        <div className="min-w-0">
                            <DialogTitle className="text-base font-semibold text-foreground">Salary Slip</DialogTitle>
                            <DialogDescription className="mt-0.5 truncate text-xs text-muted-foreground">
                                {slip.monthLabel} · {slip.slipNo}
                            </DialogDescription>
                        </div>
                        <span
                            className={cn(
                                "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                slip.isPaid
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                            )}
                        >
                            {slip.isPaid ? "Paid" : "Draft · Not paid"}
                        </span>
                    </div>
                </DialogHeader>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                    {/* Employee */}
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-3">
                        <Detail label="Employee" value={employee.name} className="font-semibold" />
                        <Detail label="Employee ID" value={employee.code} />
                        <Detail label="Contact" value={employee.contact} />
                        <Detail label="Gender" value={employee.gender} />
                        <Detail label="PAN" value={employee.pan} />
                        <Detail label="Aadhaar" value={employee.aadhaar} />
                        <Detail label="Pay Period" value={slip.periodLabel} className="col-span-2 sm:col-span-1" />
                    </dl>

                    {/* Attendance */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {[
                            { label: "Days in month", value: attendance.daysInMonth ?? "—" },
                            { label: "Full / Half days", value: attendance.fullDays !== null ? `${attendance.fullDays} / ${attendance.halfDays ?? 0}` : "—" },
                            { label: "Payable days", value: attendance.payableDays },
                            { label: "Rate / day", value: formatINR(earnings.perDay) },
                        ].map((tile) => (
                            <div key={tile.label} className="rounded-lg border border-border p-2.5">
                                <p className="text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">{tile.label}</p>
                                <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{tile.value}</p>
                            </div>
                        ))}
                    </div>

                    {/* Earnings & deductions */}
                    <div className="overflow-hidden rounded-lg border border-border">
                        <div className="flex justify-between border-b border-border bg-muted/40 px-3 py-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                            <span>Earnings & Deductions</span>
                            <span>Amount</span>
                        </div>
                        <div className="divide-y divide-border">
                            <Line label="Wages" hint={`${attendance.payableDays} days × ${formatINR(earnings.perDay)}`} value={formatINR(earnings.gross)} />
                            <Line
                                label="Salary advance recovery"
                                hint={advance.before !== null ? `From balance of ${formatINR(advance.before)}` : undefined}
                                value={`− ${formatINR(deductions.advance)}`}
                                className={deductions.advance > 0 ? "text-rose-600 dark:text-rose-400" : undefined}
                            />
                        </div>
                        <div
                            className={cn(
                                "border-t px-3 py-2.5",
                                slip.isPaid ? "border-emerald-500/25 bg-emerald-500/10" : "border-amber-500/25 bg-amber-500/10",
                            )}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs font-semibold tracking-wide text-foreground uppercase">
                                    {slip.isPaid ? "Net pay (disbursed)" : "Net payable"}
                                </span>
                                <span
                                    className={cn(
                                        "text-base font-bold tabular-nums",
                                        slip.isPaid ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400",
                                    )}
                                >
                                    {formatINR(slip.net)}
                                </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">{slip.netInWords}</p>
                        </div>
                    </div>

                    {/* Advance account + payment */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-border">
                            <p className="border-b border-border px-3 py-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                Advance account
                            </p>
                            <Line label="Opening balance" value={advance.before !== null ? formatINR(advance.before) : "—"} />
                            <Line label="Recovered" value={formatINR(advance.deducted)} />
                            <Line label="Closing balance" value={advance.after !== null ? formatINR(advance.after) : "—"} />
                        </div>
                        <div className="rounded-lg border border-border">
                            <p className="border-b border-border px-3 py-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                Payment
                            </p>
                            {slip.isPaid ? (
                                <>
                                    <Line label="Date" value={slip.payment.date} />
                                    <Line label="Mode" value={slip.payment.mode || "—"} />
                                    <Line label="Disbursed by" value={slip.payment.disbursedBy || "—"} />
                                </>
                            ) : (
                                <p className="px-3 py-2 text-[13px] text-muted-foreground">
                                    Not paid yet. Figures are provisional until payment is confirmed.
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                <DialogFooter className="flex-col-reverse gap-2 border-t border-border px-5 py-3.5 sm:flex-row sm:justify-between">
                    <Button type="button" variant="outline" onClick={handleDownload} disabled={isDownloading} className="cursor-pointer">
                        {isDownloading ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineArrowDownTray className="size-4" />}
                        <span>{isDownloading ? "Preparing PDF..." : "Download PDF"}</span>
                    </Button>
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" onClick={onClose} className="flex-1 cursor-pointer sm:flex-none">
                            Close
                        </Button>
                        {onProceedToPay && !slip.isPaid && (
                            <Button type="button" onClick={() => onProceedToPay(employeeData)} className="flex-1 cursor-pointer sm:flex-none">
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
