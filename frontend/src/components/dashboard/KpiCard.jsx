import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { percentChange } from "@/utils/format";
import { cn } from "@/lib/utils";

const VALUE_TONES = { positive: "text-positive", negative: "text-negative", neutral: "text-foreground" };

/**
 * Change against the previous period of the same length. `goodWhen` says whether going up is good
 * (sales), bad (expenses) or neither (purchases), so the colour reflects meaning, not direction.
 * Direction is always shown by the arrow and the sign as well.
 */
const Delta = ({ current, previous, goodWhen = "neutral", solid = false }) => {
    const change = percentChange(current, previous);
    if (change === null) return null;

    const rounded = Math.abs(change) < 0.05 ? 0 : change;
    const up = rounded > 0;
    const Icon = rounded === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
    const good = goodWhen === "neutral" || rounded === 0 ? null : (goodWhen === "up") === up;
    const color = solid ? "text-primary-foreground" : good === null ? "text-muted-foreground" : good ? "text-positive" : "text-negative";
    const digits = Math.abs(rounded) >= 100 ? 0 : 1;

    return (
        <p className={cn("mt-1 flex flex-wrap items-center gap-x-1 text-xs font-medium", color)}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
                {rounded === 0 ? "No change" : `${up ? "+" : "−"}${Math.abs(rounded).toFixed(digits)}%`}
            </span>
            <span className={cn("font-normal", solid ? "text-primary-foreground/80" : "text-muted-foreground")}>vs previous period</span>
        </p>
    );
};

/**
 * Headline figure: label, value, optional change vs previous period and one line of context.
 * With `href` the whole card links to the page that holds the detail. While the first load is
 * pending it shows a skeleton, never a zero.
 */
const KpiCard = ({ label, value, caption, current, previous, goodWhen, tone = "neutral", solid = false, href, loading = false, title, className }) => {
    const Comp = href ? Link : "div";
    const muted = solid ? "text-primary-foreground/80" : "text-muted-foreground";
    return (
        <Comp
            {...(href ? { to: href } : {})}
            title={title}
            className={cn(
                "flex min-w-0 flex-col rounded-md border p-3.5 sm:p-4",
                solid ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card",
                href &&
                    (solid
                        ? "outline-hidden transition-opacity hover:opacity-95 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
                        : "outline-hidden transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/60"),
                className,
            )}
        >
            <p className={cn("text-[10px] font-bold tracking-[0.08em] uppercase", muted)}>{label}</p>
            {loading ? (
                <>
                    <Skeleton className={cn("mt-2 h-7 w-3/4", solid && "bg-primary-foreground/25")} />
                    <Skeleton className={cn("mt-2 h-3.5 w-1/2", solid && "bg-primary-foreground/25")} />
                </>
            ) : (
                <>
                    <p className={cn("mt-1.5 text-xl font-bold tracking-tight break-words sm:text-2xl", solid ? "text-primary-foreground" : VALUE_TONES[tone] || VALUE_TONES.neutral)}>
                        {value}
                    </p>
                    {previous !== undefined && <Delta current={current} previous={previous} goodWhen={goodWhen} solid={solid} />}
                    {caption && <p className={cn("mt-1 text-xs", muted)}>{caption}</p>}
                </>
            )}
        </Comp>
    );
};

export default KpiCard;
