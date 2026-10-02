import { cn } from "@/lib/utils";

/**
 * Horizontal bars for a short list of categories (ageing buckets, expense categories).
 * Value text uses text colours; only the bar carries the series colour. Bars are 10px thick with a
 * rounded data end and a square baseline, and the full value is in the text, so nothing depends on hover.
 *
 * rows: [{ key, label, detail?, value, display }]
 */
const BarList = ({ rows, color = "var(--viz-1)", className }) => {
    const max = Math.max(...rows.map((row) => row.value), 0);

    return (
        <ul className={cn("space-y-3", className)}>
            {rows.map((row) => {
                const width = max > 0 && row.value > 0 ? Math.max((row.value / max) * 100, 1.5) : 0;
                return (
                    <li key={row.key}>
                        <div className="flex items-baseline justify-between gap-3 text-[13px]">
                            <span className="min-w-0 truncate text-foreground">{row.label}</span>
                            <span className="shrink-0 font-medium text-foreground tabular-nums">
                                {row.display}
                                {row.detail && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{row.detail}</span>}
                            </span>
                        </div>
                        <div className="mt-1 h-2.5 w-full rounded-r-[4px] bg-accent" aria-hidden="true">
                            <div className="h-full rounded-r-[4px]" style={{ width: `${width}%`, backgroundColor: color }} />
                        </div>
                    </li>
                );
            })}
        </ul>
    );
};

export default BarList;
