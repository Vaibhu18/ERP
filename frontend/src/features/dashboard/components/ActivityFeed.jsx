import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, ReceiptText, ShoppingCart, Wallet } from "lucide-react";
import DashCard from "@/components/dashboard/DashCard";
import { formatDateIN, formatINR, formatINRWhole } from "@/utils/format";
import { useDashboard } from "../dashboardContext";

const KINDS = {
    sale: { label: "Sale", icon: ReceiptText },
    purchase: { label: "Purchase", icon: ShoppingCart },
    receipt: { label: "Receipt", icon: ArrowDownLeft },
    payment: { label: "Payment", icon: ArrowUpRight },
    expense: { label: "Expense", icon: Wallet },
};

const RELATIVE_UNITS = [
    ["day", 86400000],
    ["hour", 3600000],
    ["minute", 60000],
];
const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "2 hours ago" for recent records; older ones fall back to the date. */
const timeAgo = (value) => {
    const elapsed = Date.now() - new Date(value).getTime();
    if (!Number.isFinite(elapsed)) return "";
    if (elapsed >= 7 * 86400000) return formatDateIN(value);
    for (const [unit, size] of RELATIVE_UNITS) {
        if (elapsed >= size) return relativeFormat.format(-Math.floor(elapsed / size), unit);
    }
    return "just now";
};

/** The latest records entered across sales, purchases, receipts and payments, and expenses. */
const ActivityFeed = ({ className }) => {
    const { activity, refresh } = useDashboard();
    const items = activity.data?.items ?? [];

    return (
        <DashCard
            title="Recent activity"
            subtitle="Latest records entered"
            section={activity}
            isEmpty={Boolean(activity.data) && items.length === 0}
            emptyTitle="Nothing recorded yet"
            emptyHint="Sales, purchases, receipts, payments and expenses show up here as they are entered."
            onRetry={refresh}
            skeletonRows={5}
            className={className}
        >
            <ul className="divide-y divide-border">
                {items.map((item) => {
                    const kind = KINDS[item.kind] || KINDS.sale;
                    const Icon = kind.icon;
                    return (
                        <li key={`${item.kind}-${item.id}`}>
                            <Link
                                to={item.href}
                                className="flex items-center gap-3 rounded-md py-2 outline-hidden transition-colors hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/60"
                            >
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                                    <Icon className="size-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] font-medium text-foreground">
                                        {kind.label}
                                        {item.title !== kind.label && ` · ${item.title}`}
                                        {item.party &&<span className="font-normal text-muted-foreground"> · {item.party}</span>}
                                    </span>
                                    <span className="block truncate text-xs text-muted-foreground">
                                        {formatDateIN(item.date)}
                                        {item.createdBy && ` · by ${item.createdBy}`} ·{" "}
                                        <time dateTime={item.createdAt}>{timeAgo(item.createdAt)}</time>
                                    </span>
                                </span>
                                <span className="shrink-0 text-[13px] font-semibold text-foreground tabular-nums" title={formatINR(item.amount)}>
                                    {formatINRWhole(item.amount)}
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </DashCard>
    );
};

export default ActivityFeed;
