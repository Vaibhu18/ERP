import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, CircleAlert, RefreshCw, Table2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const WidgetSkeleton = ({ rows = 4 }) => (
    <div className="space-y-3" role="status" aria-label="Loading">
        {Array.from({ length: rows }, (_, index) => (
            <Skeleton key={index} className="h-6 w-full" style={{ opacity: 1 - index * 0.15 }} />
        ))}
    </div>
);

export const EmptyState = ({ title, hint, className }) => (
    <div className={cn("flex flex-col items-center justify-center gap-1 py-8 text-center", className)}>
        <p className="text-sm font-medium text-foreground">{title}</p>
        {hint && <p className="max-w-xs text-xs text-muted-foreground">{hint}</p>}
    </div>
);

export const ErrorState = ({ message, onRetry }) => (
    <div role="alert" className="flex flex-col items-center justify-center gap-2 py-8 text-center">
        <CircleAlert className="size-5 text-negative" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">Could not load this section</p>
        {message && <p className="max-w-xs text-xs text-muted-foreground">{message}</p>}
        {onRetry && (
            <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-1 h-8 cursor-pointer text-[13px]">
                <RefreshCw className="size-3.5" />
                Try again
            </Button>
        )}
    </div>
);

const DataTable = ({ caption, columns, rows }) => (
    <div className="max-h-72 overflow-auto rounded-md border border-border">
        <table className="w-full text-[13px]">
            <caption className="sr-only">{caption}</caption>
            <thead>
                <tr className="bg-primary text-left text-xs text-primary-foreground">
                    {columns.map((column, index) => (
                        <th key={column} scope="col" className={cn("px-2.5 py-2 font-semibold first:rounded-tl-md last:rounded-tr-md", index > 0 && "text-right")}>
                            {column}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-t border-border even:bg-muted">
                        {row.map((cell, index) => (
                            <td key={index} className={cn("px-2.5 py-2 tabular-nums", index > 0 && "text-right")}>
                                {cell}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);

/**
 * Card for one dashboard widget. It owns the first-load skeleton, the error state with retry, the empty
 * state, and the dimmed "refreshing" frame, so every widget behaves the same.
 *
 * `section` is `{ data, loading, error }` from the dashboard context. `table` ({ caption, columns, rows })
 * adds a "Table" toggle that shows the same values as a real table, for screen readers and exact figures.
 */
const DashCard = ({
    title,
    subtitle,
    actions,
    href,
    hrefLabel = "View all",
    section,
    isEmpty = false,
    emptyTitle = "Nothing to show",
    emptyHint,
    skeletonRows = 4,
    onRetry,
    table,
    className,
    children,
}) => {
    const headingId = useId();
    const [showTable, setShowTable] = useState(false);

    const hasData = Boolean(section?.data);
    const isFirstLoad = Boolean(section?.loading) && !hasData;
    const failed = Boolean(section?.error) && !hasData;
    const isRefreshing = Boolean(section?.loading) && hasData;

    let body = children;
    if (isFirstLoad) body = <WidgetSkeleton rows={skeletonRows} />;
    else if (failed) body = <ErrorState message={section.error} onRetry={onRetry} />;
    else if (isEmpty) body = <EmptyState title={emptyTitle} hint={emptyHint} />;
    else if (table && showTable) body = <DataTable {...table} />;

    return (
        <section
            aria-labelledby={headingId}
            aria-busy={isRefreshing || isFirstLoad}
            className={cn("flex min-w-0 flex-col rounded-md border border-border bg-card", className)}
        >
            <header className="flex items-start justify-between gap-3 px-4 pt-4">
                <div className="min-w-0">
                    <h2 id={headingId} className="text-[11px] font-bold tracking-[0.08em] text-primary uppercase">
                        {title}
                    </h2>
                    {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                    {actions}
                    {table && hasData && !isEmpty && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-pressed={showTable}
                            onClick={() => setShowTable((value) => !value)}
                            className="h-8 cursor-pointer gap-1 px-2 text-xs text-muted-foreground"
                        >
                            <Table2 className="size-3.5" aria-hidden="true" />
                            {showTable ? "Chart" : "Table"}
                        </Button>
                    )}
                    {href && (
                        <Link
                            to={href}
                            className="inline-flex h-8 items-center gap-0.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-hidden transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                        >
                            {hrefLabel}
                            <ChevronRight className="size-3.5" aria-hidden="true" />
                        </Link>
                    )}
                </div>
            </header>

            <div className={cn("flex-1 px-4 pt-3 pb-4 transition-opacity", isRefreshing && "opacity-60")}>
                {body}
                {section?.error && hasData && (
                    <p role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-negative">
                        <CircleAlert className="size-3.5" aria-hidden="true" />
                        Could not refresh this section; showing the last values.
                        {onRetry && (
                            <button type="button" onClick={onRetry} className="cursor-pointer font-medium underline underline-offset-2">
                                Try again
                            </button>
                        )}
                    </p>
                )}
            </div>
        </section>
    );
};

export default DashCard;
