import { cn } from "@/lib/utils";

// Icon tile + (when highlighted) value colour per tone
const TONES = {
    neutral: { icon: "bg-muted border-border text-muted-foreground", value: "text-foreground" },
    brand: { icon: "bg-primary/10 border-primary/20 text-primary", value: "text-primary" },
    success: {
        icon: "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400",
        value: "text-emerald-600 dark:text-emerald-400",
    },
    danger: {
        icon: "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400",
        value: "text-rose-600 dark:text-rose-400",
    },
    warning: {
        icon: "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400",
        value: "text-amber-600 dark:text-amber-400",
    },
    info: {
        icon: "bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400",
        value: "text-blue-600 dark:text-blue-400",
    },
    purple: {
        icon: "bg-purple-500/10 border-purple-500/20 text-purple-600 dark:text-purple-400",
        value: "text-purple-600 dark:text-purple-400",
    },
};

/** Responsive row of StatCards: 1 column on phones, 2 on tablets, `columns` (3, 4 or 5) on desktop. */
export const StatGrid = ({ columns = 4, className, children }) => (
    <div
        className={cn(
            "grid grid-cols-1 gap-3 sm:grid-cols-2",
            columns === 3 ? "lg:grid-cols-3" : columns === 5 ? "lg:grid-cols-3 xl:grid-cols-5" : "lg:grid-cols-4",
            className,
        )}
    >
        {children}
    </div>
);

/**
 * KPI card: uppercase label, value, caption, tinted icon tile on the right.
 * `tone` colours the icon; `highlight` also colours the value (money in/out, alerts).
 * With `onClick` the whole card is a button (e.g. drill into a list).
 */
const StatCard = ({ label, value, caption, icon: Icon, tone = "neutral", highlight = false, onClick, title, className }) => {
    const palette = TONES[tone] || TONES.neutral;
    const Comp = onClick ? "button" : "div";
    return (
        <Comp
            {...(onClick ? { type: "button", onClick, title } : {})}
            className={cn(
                "flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-left shadow-2xs",
                onClick &&
                    "cursor-pointer outline-hidden transition-colors hover:border-primary/30 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/50",
                className,
            )}
        >
            <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{label}</p>
                <p
                    className={cn(
                        "mt-1 truncate text-xl font-bold tracking-tight tabular-nums",
                        highlight ? palette.value : "text-foreground",
                    )}
                >
                    {value}
                </p>
                {caption && <p className="mt-1 truncate text-xs text-muted-foreground">{caption}</p>}
            </div>
            {Icon && (
                <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl border", palette.icon)}>
                    <Icon className="size-5" />
                </div>
            )}
        </Comp>
    );
};

export default StatCard;
