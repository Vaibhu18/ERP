import DashCard from "@/components/dashboard/DashCard";
import { ChartLegend } from "@/components/dashboard/chart";
import SeriesChart from "@/components/dashboard/SeriesChart";
import { formatBucketLabel } from "@/utils/dateUtils";
import { formatINR, formatINRWhole } from "@/utils/format";
import { useDashboard } from "../dashboardContext";

const SERIES_1 = "var(--viz-1)";
const SERIES_2 = "var(--viz-2)";

const GRANULARITY_NOTE = { day: "by day", week: "by week", month: "by month" };

const sumOf = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);

/**
 * Two measures over the selected period on one money axis. The legend carries each measure's total for
 * the period. A trend needs a few points to mean anything, so very short ranges are drawn as bars.
 */
const TwoSeriesChart = ({ title, keys, type, extraLegend, href, hrefLabel, summaryLabel, emptyTitle }) => {
    const { trends, refresh } = useDashboard();
    const data = trends.data;
    const rows = data?.series ?? [];
    const granularity = data?.granularity ?? "day";
    const isEmpty = Boolean(data) && rows.every((row) => keys.every((key) => row[key.dataKey] === 0));
    const chartType = type === "bars" || rows.length < 3 ? "bars" : "area";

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
            <ChartLegend
                items={[
                    ...keys.map((key) => ({ label: key.name, color: key.color, value: formatINRWhole(sumOf(rows, key.dataKey)) })),
                    ...(extraLegend ? [extraLegend(rows)] : []),
                ]}
            />
            <SeriesChart
                data={rows}
                series={keys}
                type={chartType}
                formatX={(value) => formatBucketLabel(granularity, value)}
                formatLabel={(value) => formatBucketLabel(granularity, value, true)}
                ariaLabel={summaryLabel}
            />
        </DashCard>
    );
};

export const SalesPurchaseChart = () => (
    <TwoSeriesChart
        title="Sales and purchases"
        keys={[
            { dataKey: "sales", name: "Sales", color: SERIES_1 },
            { dataKey: "purchases", name: "Purchases", color: SERIES_2 },
        ]}
        href="/sales/invoices"
        hrefLabel="Sales"
        summaryLabel="Sales and purchases over the selected period"
        emptyTitle="No sales or purchases in this period"
    />
);

// Money in and out are discrete amounts per period, so they are always bars; the net figure rides in the legend
export const CashFlowChart = () => (
    <TwoSeriesChart
        title="Cash in and cash out"
        type="bars"
        keys={[
            { dataKey: "cashIn", name: "Cash in", color: SERIES_1 },
            { dataKey: "cashOut", name: "Cash out", color: SERIES_2 },
        ]}
        extraLegend={(rows) => {
            const net = sumOf(rows, "cashIn") - sumOf(rows, "cashOut");
            return { label: "Net", color: "var(--muted-foreground)", value: `${net < 0 ? "−" : "+"}${formatINRWhole(Math.abs(net))}` };
        }}
        href="/accounts/transactions"
        hrefLabel="Transactions"
        summaryLabel="Cash in and cash out over the selected period"
        emptyTitle="No cash movement in this period"
    />
);
