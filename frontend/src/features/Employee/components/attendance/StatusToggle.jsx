import { cn } from "@/lib/utils";
import { STATUS, STATUS_ORDER } from "../../utils/attendance";

/** Full / Half / Absent segmented control. `value` is FD | HD | A. */
const StatusToggle = ({ value, onChange, disabled, className, label = "Attendance status" }) => (
    <div
        role="radiogroup"
        aria-label={label}
        className={cn("grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/40 p-1", className)}
    >
        {STATUS_ORDER.map((code) => {
            const status = STATUS[code];
            const selected = value === code;
            return (
                <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => !selected && onChange(code)}
                    className={cn(
                        "flex h-8 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60",
                        selected
                            ? cn("shadow-2xs ring-1", status.active)
                            : "text-muted-foreground hover:bg-background hover:text-foreground dark:hover:bg-input/40",
                    )}
                >
                    <span className={cn("size-1.5 shrink-0 rounded-full", selected ? status.dot : "bg-muted-foreground/40")} />
                    {status.short}
                </button>
            );
        })}
    </div>
);

export default StatusToggle;
