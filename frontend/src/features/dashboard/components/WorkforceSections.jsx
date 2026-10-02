import { Link } from "react-router-dom";
import { CircleAlert } from "lucide-react";
import DashCard from "@/components/dashboard/DashCard";
import KpiCard from "@/components/dashboard/KpiCard";
import { ChartLegend } from "@/components/dashboard/chart";
import SeriesChart from "@/components/dashboard/SeriesChart";
import { formatBucketLabel } from "@/utils/dateUtils";
import { formatDateIN, formatINR, formatINRWhole } from "@/utils/format";
import { useDashboard } from "../dashboardContext";

const FULL = "var(--viz-1)";
const HALF = "var(--viz-3)";
const ABSENT = "var(--negative)";
const GRANULARITY_NOTE = { day: "by day", week: "by week", month: "by month" };

const plural = (count, singular, pluralWord = `${singular}s`) => `${count} ${count === 1 ? singular : pluralWord}`;
const sumOf = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);
const days = (value) => `${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 1 })} day${value === 1 ? "" : "s"}`;

const SectionHeading = ({ title, note }) => (
    <div className="mb-2.5 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-[11px] font-bold tracking-[0.08em] text-primary uppercase">{title}</h2>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
);

/** Headcount, today's attendance, attendance rate for the period, and the salary position. */
export const WorkforceKpis = () => {
    const { workforce, range } = useDashboard();
    const data = workforce.data;
    const loading = workforce.loading && !data;
    const failed = Boolean(workforce.error) && !data;

    const today = data?.today;
    const present = today ? today.fullDay + today.halfDay : 0;
    const payroll = data?.payroll;

    let presentValue = "—";
    let presentCaption;
    if (today) {
        if (today.isWeeklyOff) {
            presentValue = "Weekly off";
            presentCaption = "No attendance expected on Sunday";
        } else {
            presentValue = `${present} of ${today.roster}`;
            presentCaption = `${today.halfDay} half day · ${today.notMarked} not marked`;
        }
    }

    return (
        <section aria-label="Workforce">
            <SectionHeading title="Workforce" note={`Attendance for ${range.startDate === range.endDate ? formatDateIN(range.startDate) : `${formatDateIN(range.startDate)} – ${formatDateIN(range.endDate)}`}`} />
            {failed && (
                <p role="alert" className="mb-2 flex items-center gap-1.5 text-xs text-negative">
                    <CircleAlert className="size-3.5" aria-hidden="true" />
                    Could not load workforce figures: {workforce.error}
                </p>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <KpiCard
                    label="Active staff"
                    value={data ? String(data.headcount.active) : "—"}
                    caption={data && `${plural(data.headcount.workers, "worker")} · ${plural(data.headcount.cleaners, "cleaner")}`}
                    href="/employees"
                    loading={loading}
                />
                <KpiCard
                    label="Present today"
                    value={presentValue}
                    caption={presentCaption}
                    href="/attendance"
                    loading={loading}
                />
                <KpiCard
                    label="Attendance rate"
                    value={data?.attendance.rate != null ? `${data.attendance.rate}%` : "—"}
                    caption={data && (data.attendance.workingDays > 0 ? `${plural(data.attendance.workingDays, "working day")} in this period` : "No attendance recorded in this period")}
                    href="/attendance"
                    loading={loading}
                />
                <KpiCard
                    label="Salary to pay"
                    value={payroll ? formatINRWhole(payroll.pending.amount) : "—"}
                    tone={payroll && payroll.pending.amount > 0 ? "negative" : "neutral"}
                    caption={payroll && `${plural(payroll.pending.employees, "employee")} · ${payroll.pending.label}`}
                    href="/payroll"
                    loading={loading}
                />
                <KpiCard
                    label="Earned this month"
                    value={payroll ? formatINRWhole(payroll.accrued.amount) : "—"}
                    caption={payroll && `${plural(payroll.accrued.employees, "employee")}, not paid yet · ${payroll.accrued.label}`}
                    href="/payroll"
                    loading={loading}
                />
                <KpiCard
                    label="Staff advances"
                    value={payroll ? formatINRWhole(payroll.advances.amount) : "—"}
                    caption={payroll && `${plural(payroll.advances.employees, "employee")} with an advance`}
                    href="/employees"
                    loading={loading}
                />
            </div>
        </section>
    );
};

/** Worker-days by status for each day / week / month of the period. Absent = no attendance entered. */
export const AttendanceChart = () => {
    const { workforce, refresh } = useDashboard();
    const data = workforce.data;
    const attendance = data?.attendance;
    const rows = attendance?.series ?? [];
    const granularity = attendance?.granularity ?? "day";
    const isEmpty = Boolean(data) && attendance.workingDays === 0;

    const keys = [
        { dataKey: "fullDay", name: "Full day", color: FULL },
        { dataKey: "halfDay", name: "Half day", color: HALF },
        { dataKey: "absent", name: "Absent / not marked", color: ABSENT },
    ];

    return (
        <DashCard
            title="Attendance"
            subtitle={`Worker-days ${GRANULARITY_NOTE[granularity]}${attendance?.rate != null ? ` · ${attendance.rate}% attended` : ""}`}
            href="/attendance"
            hrefLabel="Attendance"
            section={workforce}
            isEmpty={isEmpty}
            emptyTitle="No attendance recorded in this period"
            emptyHint="Sundays and days with no entries are not counted."
            onRetry={refresh}
            skeletonRows={5}
            table={{
                caption: `Attendance ${GRANULARITY_NOTE[granularity]}`,
                columns: ["Period", "Full day", "Half day", "Absent", "Rate"],
                rows: rows.map((row) => [
                    formatBucketLabel(granularity, row.key, true),
                    row.fullDay,
                    row.halfDay,
                    row.absent,
                    row.rate == null ? "—" : `${row.rate}%`,
                ]),
            }}
        >
            <ChartLegend items={keys.map((key) => ({ label: key.name, color: key.color, value: String(sumOf(rows, key.dataKey)) }))} />
            <SeriesChart
                data={rows}
                series={keys}
                type="stacked"
                formatX={(value) => formatBucketLabel(granularity, value)}
                formatLabel={(value) => formatBucketLabel(granularity, value, true)}
                formatY={(value) => String(value)}
                formatValue={(value) => `${Number(value).toLocaleString("en-IN")}`}
                ariaLabel="Attendance by status over the selected period"
            />
        </DashCard>
    );
};

/** What was paid to staff in each of the last six months, split into cash paid and advance recovered. */
export const PayrollChart = () => {
    const { workforce, refresh } = useDashboard();
    const data = workforce.data;
    const rows = data?.payroll.trend ?? [];
    const isEmpty = Boolean(data) && rows.every((row) => row.gross === 0);

    const keys = [
        { dataKey: "net", name: "Paid to staff", color: FULL },
        { dataKey: "advanceRecovered", name: "Advance recovered", color: "var(--viz-2)" },
    ];

    return (
        <DashCard
            title="Salary by month"
            subtitle="Last 6 months, by payment month · gross = paid + advance recovered"
            href="/payroll"
            hrefLabel="Payroll"
            section={workforce}
            isEmpty={isEmpty}
            emptyTitle="No salary paid in the last 6 months"
            onRetry={refresh}
            skeletonRows={5}
            table={{
                caption: "Salary by month",
                columns: ["Month", "Employees", "Gross", "Advance recovered", "Paid"],
                rows: rows.map((row) => [formatBucketLabel("month", row.month, true), row.employees, formatINR(row.gross), formatINR(row.advanceRecovered), formatINR(row.net)]),
            }}
        >
            <ChartLegend items={keys.map((key) => ({ label: key.name, color: key.color, value: formatINRWhole(sumOf(rows, key.dataKey)) }))} />
            <SeriesChart
                data={rows}
                series={keys}
                type="stacked"
                xKey="month"
                formatX={(value) => formatBucketLabel("month", value)}
                formatLabel={(value) => formatBucketLabel("month", value, true)}
                ariaLabel="Salary paid per month for the last six months"
            />
        </DashCard>
    );
};

const Segment = ({ value, total, color, label }) =>
    value > 0 ? <div className="h-full" style={{ width: `${(value / total) * 100}%`, backgroundColor: color }} title={`${label}: ${value}`} /> : null;

const LegendRow = ({ color, label, value }) => (
    <li className="flex items-center gap-2 text-[13px]">
        <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} aria-hidden="true" />
        <span className="text-muted-foreground">{label}</span>
        <span className="ml-auto font-semibold text-foreground tabular-nums">{value}</span>
    </li>
);

/** Where today's roster stands, and who still has no attendance entered. */
export const TodayRosterCard = ({ className }) => {
    const { workforce, refresh } = useDashboard();
    const today = workforce.data?.today;
    const roster = today?.roster ?? 0;

    return (
        <DashCard
            title="Today's attendance"
            subtitle={today ? formatDateIN(today.date) : undefined}
            href="/attendance"
            hrefLabel="Mark attendance"
            section={workforce}
            isEmpty={Boolean(today) && roster === 0}
            emptyTitle="No workers added yet"
            emptyHint="Add employees to track attendance."
            onRetry={refresh}
            className={className}
        >
            {today?.isWeeklyOff ? (
                <p className="py-4 text-center text-[13px] text-muted-foreground">Sunday is the weekly off. No attendance is expected.</p>
            ) : (
                today && (
                    <>
                        <div className="flex items-baseline gap-2">
                            <p className="text-2xl font-bold tracking-tight text-foreground">{today.rate ?? 0}%</p>
                            <p className="text-xs text-muted-foreground">of {plural(roster, "worker")} attended</p>
                        </div>
                        <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-accent" role="img" aria-label={`${today.fullDay} full day, ${today.halfDay} half day, ${today.notMarked} not marked`}>
                            <Segment value={today.fullDay} total={roster} color={FULL} label="Full day" />
                            <Segment value={today.halfDay} total={roster} color={HALF} label="Half day" />
                            <Segment value={today.notMarked} total={roster} color={ABSENT} label="Not marked" />
                        </div>
                        <ul className="mt-3 space-y-1.5">
                            <LegendRow color={FULL} label="Full day" value={today.fullDay} />
                            <LegendRow color={HALF} label="Half day" value={today.halfDay} />
                            <LegendRow color={ABSENT} label="Absent / not marked" value={today.notMarked} />
                        </ul>
                        {today.notMarkedList.length > 0 && (
                            <div className="mt-3 border-t border-border pt-3">
                                <p className="mb-1.5 text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase">Not marked yet</p>
                                <ul className="space-y-1">
                                    {today.notMarkedList.map((person) => (
                                        <li key={person.id} className="flex items-center gap-2 text-[13px]">
                                            <span className="min-w-0 flex-1 truncate text-foreground">{person.name}</span>
                                            <span className="shrink-0 text-xs text-muted-foreground">{person.code}</span>
                                        </li>
                                    ))}
                                </ul>
                                {today.notMarked > today.notMarkedList.length && (
                                    <p className="mt-1.5 text-xs text-muted-foreground">+ {today.notMarked - today.notMarkedList.length} more</p>
                                )}
                            </div>
                        )}
                    </>
                )
            )}
        </DashCard>
    );
};

const PersonRow = ({ name, detail, amount, action, to }) => (
    <li className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
        <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-foreground">{name}</p>
            {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
        </div>
        <p className="shrink-0 text-[13px] font-semibold text-foreground tabular-nums" title={formatINR(amount)}>
            {formatINRWhole(amount)}
        </p>
        {action && (
            <Link
                to={to}
                aria-label={`${action} ${name}`}
                className="shrink-0 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground outline-hidden transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
            >
                {action}
            </Link>
        )}
    </li>
);

/** Last month's salary still unpaid, largest first. The amount is an estimate: days earned × day rate, less the advance. */
export const PendingSalaryCard = ({ className }) => {
    const { workforce, refresh } = useDashboard();
    const pending = workforce.data?.payroll.pending;

    return (
        <DashCard
            title="Salary to pay"
            subtitle={pending ? `${pending.label} · estimated after advance` : undefined}
            href="/payroll"
            hrefLabel="Payroll"
            section={workforce}
            isEmpty={Boolean(pending) && pending.employees === 0}
            emptyTitle="No salary pending"
            emptyHint={pending ? `Everyone with attendance in ${pending.label} has been paid.` : undefined}
            onRetry={refresh}
            className={className}
        >
            {pending && (
                <>
                    <p className="mb-3 text-2xl font-bold tracking-tight text-foreground">
                        {formatINRWhole(pending.amount)}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">for {plural(pending.employees, "employee")}</span>
                    </p>
                    <ul className="divide-y divide-border">
                        {pending.top.map((person) => (
                            <PersonRow
                                key={person.id}
                                name={person.name}
                                detail={`${person.code} · ${days(person.days)} earned`}
                                amount={person.net}
                                action="Pay"
                                to="/payroll"
                            />
                        ))}
                    </ul>
                    {pending.employees > pending.top.length && (
                        <p className="mt-2 text-xs text-muted-foreground">Showing the {pending.top.length} largest of {pending.employees}.</p>
                    )}
                </>
            )}
        </DashCard>
    );
};

/** Staff advances still to be recovered from salary. */
export const AdvancesCard = ({ className }) => {
    const { workforce, refresh } = useDashboard();
    const advances = workforce.data?.payroll.advances;

    return (
        <DashCard
            title="Staff advances"
            subtitle="Recovered from salary at payment"
            href="/employees"
            hrefLabel="Employees"
            section={workforce}
            isEmpty={Boolean(advances) && advances.employees === 0}
            emptyTitle="No advances outstanding"
            onRetry={refresh}
            className={className}
        >
            {advances && (
                <>
                    <p className="mb-3 text-2xl font-bold tracking-tight text-foreground">
                        {formatINRWhole(advances.amount)}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">across {plural(advances.employees, "employee")}</span>
                    </p>
                    <ul className="divide-y divide-border">
                        {advances.top.map((person) => (
                            <PersonRow key={person.id} name={person.name} detail={person.code} amount={person.amount} />
                        ))}
                    </ul>
                    {advances.employees > advances.top.length && (
                        <p className="mt-2 text-xs text-muted-foreground">Showing the {advances.top.length} largest of {advances.employees}.</p>
                    )}
                </>
            )}
        </DashCard>
    );
};
