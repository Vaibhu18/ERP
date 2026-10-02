import { useState } from "react";
import { Link } from "react-router-dom";
import BarList from "@/components/dashboard/BarList";
import DashCard, { EmptyState } from "@/components/dashboard/DashCard";
import { formatINR, formatINRWhole } from "@/utils/format";
import { cn } from "@/lib/utils";
import { useDashboard } from "../dashboardContext";

const SIDES = {
    receivable: { label: "Receivable", color: "var(--viz-1)", href: "/accounts/receivable", hrefLabel: "Receivables" },
    payable: { label: "Payable", color: "var(--viz-2)", href: "/accounts/payable", hrefLabel: "Payables" },
};

/**
 * Open amounts by how old the bill is. The system has no due dates, so this is age since the bill date,
 * not "overdue". Receivable and payable are toggled, not mixed, since they are opposite directions of money.
 */
export const AgeingCard = ({ className }) => {
    const { ageing, refresh } = useDashboard();
    const [side, setSide] = useState("receivable");
    const config = SIDES[side];
    const data = ageing.data?.[side];

    return (
        <DashCard
            title="Ageing by bill date"
            subtitle={data ? `${config.label} ${formatINRWhole(data.total)} in total` : undefined}
            href={config.href}
            hrefLabel={config.hrefLabel}
            section={ageing}
            onRetry={refresh}
            skeletonRows={4}
            className={className}
        >
            <div role="group" aria-label="Show" className="mb-4 inline-flex rounded-md border border-border p-0.5">
                {Object.entries(SIDES).map(([key, item]) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={side === key}
                        onClick={() => setSide(key)}
                        className={cn(
                            "cursor-pointer rounded-sm px-2.5 py-1 text-xs font-medium outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                            side === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {item.label}
                    </button>
                ))}
            </div>
            {data && data.total === 0 && <EmptyState title={`No ${config.label.toLowerCase()} amounts open`} />}
            {data && data.total > 0 && (
                <BarList
                    color={config.color}
                    rows={data.buckets.map((bucket) => ({
                        key: bucket.label,
                        label: bucket.label,
                        value: bucket.amount,
                        display: formatINRWhole(bucket.amount),
                        detail: `${bucket.count} bill${bucket.count === 1 ? "" : "s"}`,
                    }))}
                />
            )}
        </DashCard>
    );
};

/**
 * Parties with the largest balances and a direct link to record the receipt or payment.
 * The link uses the existing Transactions form deep link.
 */
export const TopPartiesCard = ({ side, className }) => {
    const { summary, refresh } = useDashboard();
    const isReceivable = side === "receivable";
    const parties = (isReceivable ? summary.data?.topDebtors : summary.data?.topCreditors) ?? [];
    const type = isReceivable ? "Credit" : "Debit";

    return (
        <DashCard
            title={isReceivable ? "Largest receivables" : "Largest payables"}
            subtitle={isReceivable ? "Who owes you the most" : "Who you owe the most"}
            href={SIDES[side].href}
            hrefLabel="View all"
            section={summary}
            isEmpty={Boolean(summary.data) && parties.length === 0}
            emptyTitle={isReceivable ? "No one owes you anything" : "You owe no one"}
            onRetry={refresh}
            className={className}
        >
            <ol className="divide-y divide-border">
                {parties.map((party) => (
                    <li key={party.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-foreground">{party.name || party.code}</p>
                            <p className="text-xs text-muted-foreground">
                                {party.code} · {party.type}
                            </p>
                        </div>
                        <p className="shrink-0 text-[13px] font-semibold text-foreground tabular-nums" title={formatINR(party.amount)}>
                            {formatINRWhole(party.amount)}
                        </p>
                        <Link
                            to={`/accounts/transactions?tab=add&type=${type}&custId=${party.id}`}
                            aria-label={`${isReceivable ? "Collect from" : "Pay"} ${party.name || party.code}`}
                            className="shrink-0 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground outline-hidden transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
                        >
                            {isReceivable ? "Collect" : "Pay"}
                        </Link>
                    </li>
                ))}
            </ol>
        </DashCard>
    );
};
