import BarList from "@/components/dashboard/BarList";
import DashCard from "@/components/dashboard/DashCard";
import StatusBadge from "@/components/dashboard/StatusBadge";
import { formatINR, formatINRWhole } from "@/utils/format";
import { useDashboard } from "../dashboardContext";

const UNIT_LABEL = { QTY: "pcs", WEIGHT: "kg" };
const withUnit = (value, unit) => `${Number(value).toLocaleString("en-IN")} ${UNIT_LABEL[unit] || ""}`.trim();
const MAX_INVENTORY_ROWS = 8;
const MAX_EXPENSE_ROWS = 6;

/** Finished-goods stock, lowest first so the products that need attention are at the top. */
export const InventoryCard = ({ className }) => {
    const { inventory, refresh } = useDashboard();
    const data = inventory.data;
    const items = data?.items ?? [];
    const attention = (data?.outOfStock ?? 0) + (data?.lowStock ?? 0);

    return (
        <DashCard
            title="Stock"
            subtitle={
                data
                    ? attention > 0
                        ? `${data.outOfStock} out of stock, ${data.lowStock} low (${data.lowStockThreshold} or less)`
                        : `${data.totalItems} products, all above ${data.lowStockThreshold}`
                    : undefined
            }
            href="/inventory/stock-ledger"
            hrefLabel="Stock ledger"
            section={inventory}
            isEmpty={Boolean(data) && items.length === 0}
            emptyTitle="No stock recorded yet"
            emptyHint="Stock appears here once production is entered."
            onRetry={refresh}
            className={className}
        >
            <ul className="divide-y divide-border">
                {items.slice(0, MAX_INVENTORY_ROWS).map((item) => (
                    <li key={item.productId} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                        <p className="min-w-0 flex-1 truncate text-[13px] text-foreground">{item.name}</p>
                        {item.status === "OUT" && <StatusBadge tone="negative">Out of stock</StatusBadge>}
                        {item.status === "LOW" && <StatusBadge tone="warning">Low</StatusBadge>}
                        <p className="w-24 shrink-0 text-right text-[13px] font-semibold text-foreground tabular-nums">
                            {withUnit(item.availableStock, item.unit)}
                        </p>
                    </li>
                ))}
            </ul>
            {items.length > MAX_INVENTORY_ROWS && (
                <p className="mt-2 text-xs text-muted-foreground">
                    Showing the {MAX_INVENTORY_ROWS} lowest of {items.length} products.
                </p>
            )}
        </DashCard>
    );
};

/** Output for the period by product and shift. Pieces and kilograms are never added together. */
export const ProductionCard = ({ className }) => {
    const { trends, refresh } = useDashboard();
    const rows = trends.data?.productionByProduct ?? [];

    return (
        <DashCard
            title="Production output"
            subtitle="By product and shift, this period"
            href="/production"
            hrefLabel="Production"
            section={trends}
            isEmpty={Boolean(trends.data) && rows.length === 0}
            emptyTitle="No production in this period"
            onRetry={refresh}
            className={className}
        >
            <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-[13px]">
                    <caption className="sr-only">Production output by product and shift</caption>
                    <thead>
                        <tr className="bg-primary text-xs text-primary-foreground">
                            <th scope="col" className="px-2.5 py-2 text-left font-semibold">Product</th>
                            <th scope="col" className="px-2.5 py-2 text-right font-semibold">Day</th>
                            <th scope="col" className="px-2.5 py-2 text-right font-semibold">Night</th>
                            <th scope="col" className="px-2.5 py-2 text-right font-semibold">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.productId} className="border-t border-border even:bg-muted">
                                <th scope="row" className="max-w-40 truncate px-2.5 py-2 text-left font-semibold text-foreground">{row.name}</th>
                                <td className="px-2.5 py-2 text-right text-muted-foreground tabular-nums">{withUnit(row.day, row.unit)}</td>
                                <td className="px-2.5 py-2 text-right text-muted-foreground tabular-nums">{withUnit(row.night, row.unit)}</td>
                                <td className="px-2.5 py-2 text-right font-semibold text-foreground tabular-nums">{withUnit(row.total, row.unit)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </DashCard>
    );
};

/** Where the period's expenses went. Categories past the top few are grouped so the list stays short. */
export const ExpenseCard = ({ className }) => {
    const { trends, refresh } = useDashboard();
    const categories = trends.data?.expensesByCategory ?? [];

    const top = categories.slice(0, MAX_EXPENSE_ROWS);
    const rest = categories.slice(MAX_EXPENSE_ROWS);
    const rows = top.map((category) => ({
        key: category.category,
        label: category.category,
        value: category.amount,
        display: formatINRWhole(category.amount),
        detail: `${category.count}`,
    }));
    if (rest.length > 0) {
        const amount = rest.reduce((sum, category) => sum + category.amount, 0);
        rows.push({
            key: "other",
            label: `Other (${rest.length} categories)`,
            value: amount,
            display: formatINRWhole(amount),
            detail: `${rest.reduce((sum, category) => sum + category.count, 0)}`,
        });
    }
    const total = categories.reduce((sum, category) => sum + category.amount, 0);

    return (
        <DashCard
            title="Expenses by category"
            subtitle={categories.length > 0 ? `${formatINR(total)} this period · entries beside each amount` : "This period"}
            href="/expense"
            hrefLabel="Expenses"
            section={trends}
            isEmpty={Boolean(trends.data) && categories.length === 0}
            emptyTitle="No expenses in this period"
            onRetry={refresh}
            className={className}
        >
            <BarList rows={rows} color="var(--viz-1)" />
        </DashCard>
    );
};
