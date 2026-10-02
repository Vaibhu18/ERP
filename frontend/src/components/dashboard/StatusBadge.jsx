import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

// Status is always icon + text (+ colour), never colour alone
const TONES = {
    positive: { className: "border-positive/25 bg-positive/10 text-positive", icon: CircleCheck },
    negative: { className: "border-negative/25 bg-negative/10 text-negative", icon: CircleAlert },
    warning: { className: "border-warning/30 bg-warning/10 text-warning", icon: TriangleAlert },
    info: { className: "border-info/25 bg-info/10 text-info", icon: Info },
    neutral: { className: "border-border bg-muted text-muted-foreground", icon: null },
};

const StatusBadge = ({ tone = "neutral", icon = true, children, className }) => {
    const { className: toneClass, icon: Icon } = TONES[tone] || TONES.neutral;
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-[0.06em] whitespace-nowrap uppercase",
                toneClass,
                className,
            )}
        >
            {icon && Icon && <Icon className="size-3 shrink-0" aria-hidden="true" />}
            {children}
        </span>
    );
};

export default StatusBadge;
