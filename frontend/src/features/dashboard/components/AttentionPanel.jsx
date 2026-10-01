import { Link } from "react-router-dom";
import { ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import DashCard from "@/components/dashboard/DashCard";
import { formatINRWhole } from "@/utils/format";
import { cn } from "@/lib/utils";
import { useDashboard } from "../dashboardContext";

// Severity is carried by the icon and the label as well as the colour
const SEVERITY = {
    danger: { icon: CircleAlert, label: "Urgent", text: "text-negative", ring: "border-negative/30 hover:border-negative/60" },
    warning: { icon: TriangleAlert, label: "Check", text: "text-warning", ring: "border-warning/30 hover:border-warning/60" },
    info: { icon: Info, label: "For your information", text: "text-info", ring: "border-border hover:border-info/50" },
};

const AlertItem = ({ alert }) => {
    const severity = SEVERITY[alert.severity] || SEVERITY.info;
    const Icon = severity.icon;
    return (
        <li>
            <Link
                to={alert.href}
                className={cn(
                    "group flex items-start gap-3 rounded-lg border bg-background p-3 outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                    severity.ring,
                )}
            >
                <Icon className={cn("mt-0.5 size-4 shrink-0", severity.text)} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-foreground">
                        <span className="sr-only">{severity.label}: </span>
                        {alert.title}
                        {alert.amount !== undefined && (
                            <span className="ml-1.5 font-semibold tabular-nums">{formatINRWhole(Math.abs(alert.amount))}</span>
                        )}
                    </p>
                    {alert.detail && <p className="mt-0.5 text-xs text-muted-foreground">{alert.detail}</p>}
                </div>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
        </li>
    );
};

/** "What needs my attention?" Most urgent first; each item opens the page where it is resolved. */
const AttentionPanel = ({ className }) => {
    const { alerts, refresh } = useDashboard();
    const items = alerts.data?.alerts ?? [];

    return (
        <DashCard
            title="Needs attention"
            subtitle={items.length > 0 ? `${items.length} item${items.length === 1 ? "" : "s"} to look at` : undefined}
            section={alerts}
            onRetry={refresh}
            skeletonRows={3}
            className={className}
        >
            {items.length === 0 ? (
                <div className="flex items-center gap-2 py-2 text-[13px] text-foreground">
                    <CircleCheck className="size-4 text-positive" aria-hidden="true" />
                    Nothing needs attention right now.
                </div>
            ) : (
                <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {items.map((alert) => (
                        <AlertItem key={alert.id} alert={alert} />
                    ))}
                </ul>
            )}
        </DashCard>
    );
};

export default AttentionPanel;
