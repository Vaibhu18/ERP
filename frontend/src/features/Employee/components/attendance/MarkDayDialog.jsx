import { HiOutlineCheck } from "react-icons/hi2";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { STATUS, STATUS_ORDER, formatDayLabel, initials } from "../../utils/attendance";

const UNITS = { FD: "Counts 1 day", HD: "Counts ½ day", A: "Not paid" };

/** One-tap status picker for a register cell. `target`: { empId, name, dateStr, code } */
const MarkDayDialog = ({ target, onClose, onSelect }) => (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-[calc(100vw-1.5rem)] gap-5 sm:max-w-md">
            {target && (
                <>
                    <DialogHeader className="text-left">
                        <div className="flex items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                                {initials(target.name)}
                            </span>
                            <div className="min-w-0">
                                <DialogTitle className="truncate text-base">{target.name}</DialogTitle>
                                <DialogDescription className="text-xs">{formatDayLabel(target.dateStr, { weekday: "long" })}</DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    <div role="radiogroup" aria-label="Attendance status" className="grid grid-cols-3 gap-2">
                        {STATUS_ORDER.map((code) => {
                            const status = STATUS[code];
                            const selected = target.code === code;
                            return (
                                <button
                                    key={code}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => (selected ? onClose() : onSelect(code))}
                                    className={cn(
                                        "relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-2 py-3.5 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                                        selected ? cn("border-transparent ring-1", status.active) : "border-border hover:bg-muted/60",
                                    )}
                                >
                                    {selected && <HiOutlineCheck className="absolute top-1.5 right-1.5 size-3.5" />}
                                    <span className={cn("flex h-7 min-w-9 items-center justify-center rounded-md px-1.5 text-[11px] font-bold ring-1", status.chip)}>
                                        {code}
                                    </span>
                                    <span className="text-[13px] font-semibold text-foreground">{status.label}</span>
                                    <span className="text-[11px] text-muted-foreground">{UNITS[code]}</span>
                                </button>
                            );
                        })}
                    </div>
                    <p className="-mt-2 text-[11px] text-muted-foreground">Saved as soon as you pick a status.</p>
                </>
            )}
        </DialogContent>
    </Dialog>
);

export default MarkDayDialog;
