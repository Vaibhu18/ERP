import { formatMoneyTooltip } from "./chartTheme";

/** Recharts tooltip: one readout for every series at the hovered position, values first and names second. */
export const ChartTooltip = ({ active, payload, label, labelFormatter, valueFormatter = formatMoneyTooltip }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="min-w-40 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
            <p className="mb-1.5 font-medium text-muted-foreground">{labelFormatter ? labelFormatter(label) : label}</p>
            {payload.map((item) => (
                <div key={item.dataKey} className="flex items-center gap-2 py-0.5">
                    <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
                    <span className="text-muted-foreground">{item.name}</span>
                    <span className="ml-auto pl-4 text-[13px] font-semibold text-foreground tabular-nums">
                        {valueFormatter(item.value)}
                    </span>
                </div>
            ))}
        </div>
    );
};

/** Always shown above a chart with two or more series, so identity never depends on colour alone. */
export const ChartLegend = ({ items }) => (
    <ul className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {items.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
                <span
                    className={item.shape === "bar" ? "size-2.5 rounded-xs" : "h-0.5 w-3.5 rounded-full"}
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                />
                {item.label}
            </li>
        ))}
    </ul>
);
