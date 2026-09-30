import { cn } from "@/lib/utils";

/**
 * Underline tabs used directly under a PageHeader.
 * items: [{ value, label, icon?, count?, status? }] — `status` renders an amber pill (e.g. "Editing").
 */
const PageTabs = ({ value, onChange, items, className }) => (
    // Scrolls sideways on narrow screens without showing a scrollbar
    <div
        role="tablist"
        className={cn(
            "flex gap-6 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            className,
        )}
    >
        {items.map((item) => {
            const selected = item.value === value;
            const Icon = item.icon;
            return (
                <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onChange(item.value)}
                    className={cn(
                        "relative flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-t-md text-[13.5px] font-medium whitespace-nowrap text-muted-foreground outline-hidden transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
                        selected && "font-semibold text-foreground",
                    )}
                >
                    {Icon && <Icon className="size-4 shrink-0" />}
                    <span>{item.label}</span>
                    {item.count !== undefined && item.count !== null && (
                        <span
                            className={cn(
                                "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                                selected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                            )}
                        >
                            {item.count}
                        </span>
                    )}
                    {item.status && (
                        <span className="inline-flex h-5 items-center rounded-full bg-amber-500/15 px-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            {item.status}
                        </span>
                    )}
                    {selected && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary" />}
                </button>
            );
        })}
    </div>
);

export default PageTabs;
