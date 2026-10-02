import { formatMoneyTooltip } from "./chartTheme";

/**
 * Recharts tooltip in the bills' style: small uppercase heading, one swatch row per series with the value
 * right-aligned, and an optional total (stacked charts) below a hairline.
 */
export const ChartTooltip = ({ active, payload, label, labelFormatter, valueFormatter = formatMoneyTooltip, showTotal = false, totalLabel = "Total" }) => {
    if (!active || !payload?.length) return null;
    const total = payload.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
    return (
        <div className="min-w-44 rounded-md border border-border bg-popover px-3 py-2.5 text-xs shadow-lg">
            <p className="mb-1.5 text-[10px] font-bold tracking-[0.08em] text-primary uppercase">
                {labelFormatter ? labelFormatter(label) : label}
            </p>
            {payload.map((item) => (
                <div key={item.dataKey} className="flex items-center gap-2 py-0.5">
                    <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color || item.fill }} aria-hidden="true" />
                    <span className="text-muted-foreground">{item.name}</span>
                    <span className="ml-auto pl-4 text-[13px] font-semibold text-foreground tabular-nums">{valueFormatter(item.value)}</span>
                </div>
            ))}
            {showTotal && payload.length > 1 && (
                <div className="mt-1.5 flex items-center border-t border-border pt-1.5">
                    <span className="font-semibold text-foreground">{totalLabel}</span>
                    <span className="ml-auto text-[13px] font-bold text-foreground tabular-nums">{valueFormatter(total)}</span>
                </div>
            )}
        </div>
    );
};

/**
 * Legend that doubles as the chart's totals: swatch, name and (optionally) the figure for the period.
 * Always shown above a chart with two or more series, so identity never depends on colour alone.
 */
export const ChartLegend = ({ items }) => (
    <ul className="mb-3 flex flex-wrap items-stretch gap-2">
        {items.map((item) => (
            <li key={item.label} className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-muted px-2.5 py-1.5">
                <span
                    className={item.shape === "line" ? "h-0.5 w-3.5 shrink-0 rounded-full" : "size-2.5 shrink-0 rounded-[3px]"}
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                />
                <span className="text-xs text-muted-foreground">{item.label}</span>
                {item.value !== undefined && <span className="text-[13px] font-bold text-foreground tabular-nums">{item.value}</span>}
            </li>
        ))}
    </ul>
);
