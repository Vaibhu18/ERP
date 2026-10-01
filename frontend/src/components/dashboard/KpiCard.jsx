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
const Delta = ({ current, previous, goodWhen = "neutral" }) => {
    const change = percentChange(current, previous);
    if (change === null) return null;

    const rounded = Math.abs(change) < 0.05 ? 0 : change;
    const up = rounded > 0;
    const Icon = rounded === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
    const good = goodWhen === "neutral" || rounded === 0 ? null : (goodWhen === "up") === up;
    const color = good === null ? "text-muted-foreground" : good ? "text-positive" : "text-negative";
    const digits = Math.abs(rounded) >= 100 ? 0 : 1;

    return (
        <p className={cn("mt-1 flex flex-wrap items-center gap-x-1 text-xs font-medium", color)}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
                {rounded === 0 ? "No change" : `${up ? "+" : "−"}${Math.abs(rounded).toFixed(digits)}%`}
            </span>
            <span className="font-normal text-muted-foreground">vs previous period</span>
        </p>
    );
};

/**
 * Headline figure: label, value, optional change vs previous period and one line of context.
 * With `href` the whole card links to the page that holds the detail. While the first load is
 * pending it shows a skeleton, never a zero.
 */
const KpiCard = ({ label, value, caption, current, previous, goodWhen, tone = "neutral", href, loading = false, title, className }) => {
    const Comp = href ? Link : "div";
    return (
        <Comp
            {...(href ? { to: href } : {})}
            title={title}
            className={cn(
                "flex min-w-0 flex-col rounded-lg border border-border bg-card p-3.5 shadow-2xs sm:p-4",
                href &&
                    "outline-hidden transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/60",
                className,
            )}
        >
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            {loading ? (
                <>
                    <Skeleton className="mt-2 h-7 w-3/4" />
                    <Skeleton className="mt-2 h-3.5 w-1/2" />
                </>
            ) : (
                <>
                    <p className={cn("mt-1 text-xl font-semibold tracking-tight break-words sm:text-2xl", VALUE_TONES[tone] || VALUE_TONES.neutral)}>
                        {value}
                    </p>
                    {previous !== undefined && <Delta current={current} previous={previous} goodWhen={goodWhen} />}
                    {caption && <p className="mt-1 text-xs text-muted-foreground">{caption}</p>}
                </>
            )}
        </Comp>
    );
};

export default KpiCard;
