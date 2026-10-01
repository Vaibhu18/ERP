import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import DashCard from "@/components/dashboard/DashCard";
import { ChartLegend, ChartTooltip } from "@/components/dashboard/chart";
import { AXIS_TICK, GRID_PROPS } from "@/components/dashboard/chartTheme";
import { formatBucketLabel } from "@/utils/dateUtils";
import { formatCompactINR, formatINR } from "@/utils/format";
import { useDashboard } from "../dashboardContext";

const BLUE = "var(--viz-1)";
const ORANGE = "var(--viz-2)";

const GRANULARITY_NOTE = { day: "by day", week: "by week", month: "by month" };

/**
 * Two measures over the selected period on one money axis. A line needs a few points to mean anything,
 * so very short ranges (today, a couple of days) are drawn as bars. Every value is also in the table view.
 */
const TwoSeriesChart = ({ title, keys, href, hrefLabel, summaryLabel, emptyTitle }) => {
    const { trends, refresh } = useDashboard();
    const data = trends.data;
    const rows = data?.series ?? [];
    const granularity = data?.granularity ?? "day";
    const isEmpty = Boolean(data) && rows.every((row) => keys.every((key) => row[key.dataKey] === 0));
    const asBars = rows.length < 3 || keys.some((key) => key.bar);

    const tick = (value) => formatBucketLabel(granularity, value);
    const sharedAxes = (
        <>
            <CartesianGrid {...GRID_PROPS} />
            <XAxis
                dataKey="key"
                tickFormatter={tick}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                minTickGap={16}
                tickMargin={8}
            />
            <YAxis tickFormatter={formatCompactINR} tick={AXIS_TICK} tickLine={false} axisLine={false} width={64} />
            <Tooltip
                cursor={asBars ? { fill: "var(--muted)", opacity: 0.5 } : { stroke: "var(--border)" }}
                content={<ChartTooltip labelFormatter={(value) => formatBucketLabel(granularity, value, true)} />}
            />
        </>
    );

    return (
        <DashCard
            title={title}
            subtitle={GRANULARITY_NOTE[granularity]}
            href={href}
            hrefLabel={hrefLabel}
            section={trends}
            isEmpty={isEmpty}
            emptyTitle={emptyTitle}
            emptyHint="Try a longer period."
            onRetry={refresh}
            skeletonRows={5}
            table={{
                caption: `${title} ${GRANULARITY_NOTE[granularity]}`,
                columns: ["Period", ...keys.map((key) => key.name)],
                rows: rows.map((row) => [formatBucketLabel(granularity, row.key, true), ...keys.map((key) => formatINR(row[key.dataKey]))]),
            }}
        >
            <ChartLegend items={keys.map((key) => ({ label: key.name, color: key.color, shape: asBars ? "bar" : "line" }))} />
            <div role="img" aria-label={`${summaryLabel}. Open the table view for exact values.`} className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    {asBars ? (
                        <BarChart data={rows} barGap={2} barCategoryGap="25%" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                            {sharedAxes}
                            {keys.map((key) => (
                                <Bar
                                    key={key.dataKey}
                                    dataKey={key.dataKey}
                                    name={key.name}
                                    fill={key.color}
                                    radius={[4, 4, 0, 0]}
                                    maxBarSize={24}
                                    isAnimationActive={false}
                                />
                            ))}
                        </BarChart>
                    ) : (
                        <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                            {sharedAxes}
                            {keys.map((key) => (
                                <Line
                                    key={key.dataKey}
                                    type="linear"
                                    dataKey={key.dataKey}
                                    name={key.name}
                                    stroke={key.color}
                                    strokeWidth={2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    dot={rows.length <= 12 ? { r: 4, fill: key.color, stroke: "var(--card)", strokeWidth: 2 } : false}
                                    activeDot={{ r: 5, fill: key.color, stroke: "var(--card)", strokeWidth: 2 }}
                                    isAnimationActive={false}
                                />
                            ))}
                        </LineChart>
                    )}
                </ResponsiveContainer>
            </div>
        </DashCard>
    );
};

export const SalesPurchaseChart = () => (
    <TwoSeriesChart
        title="Sales and purchases"
        keys={[
            { dataKey: "sales", name: "Sales", color: BLUE },
            { dataKey: "purchases", name: "Purchases", color: ORANGE },
        ]}
        href="/sales/invoices"
        hrefLabel="Sales"
        summaryLabel="Sales and purchases over the selected period"
        emptyTitle="No sales or purchases in this period"
    />
);

// Money in and out are discrete amounts per period, so they are always bars
export const CashFlowChart = () => (
    <TwoSeriesChart
        title="Cash in and cash out"
        keys={[
            { dataKey: "cashIn", name: "Cash in", color: BLUE, bar: true },
            { dataKey: "cashOut", name: "Cash out", color: ORANGE, bar: true },
        ]}
        href="/accounts/transactions"
        hrefLabel="Transactions"
        summaryLabel="Cash in and cash out over the selected period"
        emptyTitle="No cash movement in this period"
    />
);
