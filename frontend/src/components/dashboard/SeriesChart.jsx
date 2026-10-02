import { useId } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactINR } from "@/utils/format";
import { ChartTooltip } from "./chart";
import { AXIS_TICK, GRID_PROPS, formatMoneyTooltip } from "./chartTheme";

/**
 * One chart design for every dashboard time series.
 *
 *   type "area"    overlapping trends (sales vs purchases): soft gradient under a 2px line
 *   type "bars"    side-by-side amounts per period (cash in / out): slim rounded bars
 *   type "stacked" parts of a whole per period (attendance, salary): stacked bars, rounded at the top
 *
 * series: [{ dataKey, name, color }], bottom to top for stacked charts. Every value is also in the
 * DashCard table view, and the tooltip reads every series at the hovered period.
 */
const SeriesChart = ({
    data,
    series,
    type = "area",
    xKey = "key",
    formatX = (value) => value,
    formatLabel,
    formatY = formatCompactINR,
    formatValue = formatMoneyTooltip,
    showTotal = type === "stacked",
    height = 240,
    ariaLabel,
}) => {
    const gradientId = useId().replace(/:/g, "");
    const margin = { top: 8, right: 8, bottom: 0, left: 0 };
    const isArea = type === "area";

    const axes = (
        <>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis
                dataKey={xKey}
                tickFormatter={formatX}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                minTickGap={18}
                tickMargin={8}
            />
            <YAxis tickFormatter={formatY} tick={AXIS_TICK} tickLine={false} axisLine={false} width={56} tickCount={5} />
            <Tooltip
                cursor={isArea ? { stroke: "var(--primary)", strokeDasharray: "3 3", strokeOpacity: 0.5 } : { fill: "var(--accent)", opacity: 0.7 }}
                content={<ChartTooltip labelFormatter={formatLabel} valueFormatter={formatValue} showTotal={showTotal} />}
            />
        </>
    );

    return (
        <div role="img" aria-label={ariaLabel ? `${ariaLabel}. Open the table view for exact values.` : undefined} className="w-full" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
                {isArea ? (
                    <AreaChart data={data} margin={margin}>
                        <defs>
                            {series.map((item) => (
                                <linearGradient key={item.dataKey} id={`${gradientId}-${item.dataKey}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={item.color} stopOpacity={0.28} />
                                    <stop offset="100%" stopColor={item.color} stopOpacity={0.02} />
                                </linearGradient>
                            ))}
                        </defs>
                        {axes}
                        {series.map((item) => (
                            <Area
                                key={item.dataKey}
                                type="monotone"
                                dataKey={item.dataKey}
                                name={item.name}
                                stroke={item.color}
                                strokeWidth={2}
                                fill={`url(#${gradientId}-${item.dataKey})`}
                                dot={data.length <= 12 ? { r: 3, fill: "var(--card)", stroke: item.color, strokeWidth: 2 } : false}
                                activeDot={{ r: 5, fill: item.color, stroke: "var(--card)", strokeWidth: 2 }}
                                isAnimationActive={false}
                            />
                        ))}
                    </AreaChart>
                ) : (
                    <BarChart data={data} margin={margin} barGap={type === "bars" ? 3 : 0} barCategoryGap="28%">
                        {axes}
                        {series.map((item, index) => (
                            <Bar
                                key={item.dataKey}
                                dataKey={item.dataKey}
                                name={item.name}
                                fill={item.color}
                                stackId={type === "stacked" ? "stack" : undefined}
                                radius={type === "stacked" ? (index === series.length - 1 ? [3, 3, 0, 0] : 0) : [3, 3, 0, 0]}
                                maxBarSize={type === "stacked" ? 28 : 16}
                                isAnimationActive={false}
                            />
                        ))}
                    </BarChart>
                )}
            </ResponsiveContainer>
        </div>
    );
};

export default SeriesChart;
