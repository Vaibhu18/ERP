import { CircleAlert } from "lucide-react";
import KpiCard from "@/components/dashboard/KpiCard";
import { formatDateIN, formatINRWhole } from "@/utils/format";
import { useDashboard } from "../dashboardContext";

const plural = (count, singular, pluralWord = `${singular}s`) => `${count} ${count === 1 ? singular : pluralWord}`;
const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatINRWhole(Math.abs(value))}`;

const SectionHeading = ({ title, note }) => (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-[13px] font-semibold text-foreground">{title}</h2>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
);

/** Cash, receivable and payable as they stand now. These do not depend on the selected period. */
export const PositionKpis = () => {
    const { summary } = useDashboard();
    const data = summary.data;
    const loading = summary.loading && !data;
    const failed = Boolean(summary.error) && !data;

    const reconciliation = data?.cash.reconciliation;
    const differs = reconciliation && Math.abs(reconciliation.balanceDifference) > 0.01;
    const cleaning = data?.payable.cleaningTeams;
    const advances = data?.receivable.staffAdvances ?? 0;

    return (
        <section aria-label="Position today">
            <SectionHeading title="Where we stand today" note="Not affected by the period" />
            {failed && <FailedNote message={summary.error} />}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <KpiCard
                    label="Cash balance"
                    value={data ? formatINRWhole(data.cash.bookBalance) : "—"}
                    tone={data && data.cash.bookBalance < 0 ? "negative" : "neutral"}
                    caption={
                        differs ? (
                            <span className="inline-flex items-start gap-1">
                                <CircleAlert className="mt-px size-3.5 shrink-0 text-warning" aria-hidden="true" />
                                <span>Differs from the cash book by {formatINRWhole(Math.abs(reconciliation.balanceDifference))}</span>
                            </span>
                        ) : (
                            "Matches the cash book"
                        )
                    }
                    href="/accounts/transactions"
                    loading={loading}
                    className="col-span-2 lg:col-span-1"
                />
                <KpiCard
                    label="Receivable"
                    value={data ? formatINRWhole(data.receivable.total) : "—"}
                    caption={
                        data &&
                        `${plural(data.receivable.parties, "party", "parties")} ${data.receivable.parties === 1 ? "owes" : "owe"} you${advances > 0 ? ` · plus ${formatINRWhole(advances)} staff advances, not included` : ""}`
                    }
                    href="/accounts/receivable"
                    loading={loading}
                />
                <KpiCard
                    label="Payable"
                    value={data ? formatINRWhole(data.payable.total) : "—"}
                    caption={
                        data &&
                        `${plural(data.payable.parties, "party", "parties")} to be paid${cleaning?.amount > 0 ? ` · plus ${formatINRWhole(cleaning.amount)} to cleaning teams, not included` : ""}`
                    }
                    href="/accounts/payable"
                    loading={loading}
                />
            </div>
        </section>
    );
};

const rangeNote = (range) =>
    range.startDate === range.endDate
        ? formatDateIN(range.startDate)
        : `${formatDateIN(range.startDate)} – ${formatDateIN(range.endDate)}`;

/** Business activity for the selected period, each compared with the previous period of the same length. */
export const PeriodKpis = () => {
    const { summary, range } = useDashboard();
    const data = summary.data;
    const loading = summary.loading && !data;
    const failed = Boolean(summary.error) && !data;

    const production = data?.production;
    const productionValue = production
        ? [production.pieces > 0 && `${production.pieces.toLocaleString("en-IN")} pcs`, production.kilograms > 0 && `${production.kilograms.toLocaleString("en-IN")} kg`]
              .filter(Boolean)
              .join(" · ") || "None"
        : "—";

    return (
        <section aria-label="This period">
            <SectionHeading title="This period" note={rangeNote(range)} />
            {failed && <FailedNote message={summary.error} />}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                    label="Sales"
                    value={data ? formatINRWhole(data.sales.amount) : "—"}
                    current={data?.sales.amount}
                    previous={data?.sales.previousAmount}
                    goodWhen="up"
                    caption={data && plural(data.sales.count, "invoice")}
                    href="/sales/invoices"
                    loading={loading}
                />
                <KpiCard
                    label="Purchases"
                    value={data ? formatINRWhole(data.purchases.amount) : "—"}
                    current={data?.purchases.amount}
                    previous={data?.purchases.previousAmount}
                    caption={data && plural(data.purchases.count, "bill")}
                    href="/purchases/bills"
                    loading={loading}
                />
                <KpiCard
                    label="Expenses"
                    value={data ? formatINRWhole(data.expenses.amount) : "—"}
                    current={data?.expenses.amount}
                    previous={data?.expenses.previousAmount}
                    goodWhen="down"
                    caption={data && `${plural(data.expenses.count, "entry", "entries")}${data.expenses.gst > 0 ? ` · GST ${formatINRWhole(data.expenses.gst)}` : ""}`}
                    href="/expense"
                    loading={loading}
                />
                <KpiCard
                    label="Salaries paid"
                    value={data ? formatINRWhole(data.payroll.net) : "—"}
                    current={data?.payroll.net}
                    previous={data?.payroll.previousNet}
                    caption={
                        data &&
                        `${plural(data.payroll.count, "payment")} · gross ${formatINRWhole(data.payroll.gross)}${data.payroll.advanceRecovered > 0 ? `, advances recovered ${formatINRWhole(data.payroll.advanceRecovered)}` : ""}`
                    }
                    href="/payroll"
                    loading={loading}
                />
                <KpiCard
                    label="Cash in"
                    value={data ? formatINRWhole(data.cashFlow.in) : "—"}
                    current={data?.cashFlow.in}
                    previous={data?.cashFlow.previousIn}
                    goodWhen="up"
                    caption="Receipts and bill payments received"
                    href="/accounts/transactions"
                    loading={loading}
                />
                <KpiCard
                    label="Cash out"
                    value={data ? formatINRWhole(data.cashFlow.out) : "—"}
                    current={data?.cashFlow.out}
                    previous={data?.cashFlow.previousOut}
                    caption="Payments, expenses, salaries and cleaning"
                    href="/accounts/transactions"
                    loading={loading}
                />
                <KpiCard
                    label="Net cash flow"
                    value={data ? signed(data.cashFlow.net) : "—"}
                    tone={data ? (data.cashFlow.net > 0 ? "positive" : data.cashFlow.net < 0 ? "negative" : "neutral") : "neutral"}
                    caption="Cash in minus cash out"
                    href="/accounts/transactions"
                    loading={loading}
                />
                <KpiCard
                    label="Production output"
                    value={productionValue}
                    caption={data && plural(production.entries, "entry", "entries")}
                    href="/production"
                    loading={loading}
                />
            </div>
        </section>
    );
};

const FailedNote = ({ message }) => (
    <p role="alert" className="mb-2 flex items-center gap-1.5 text-xs text-negative">
        <CircleAlert className="size-3.5" aria-hidden="true" />
        Could not load the figures: {message}
    </p>
);
