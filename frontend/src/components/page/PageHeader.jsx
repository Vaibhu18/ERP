import { cn } from "@/lib/utils";

/**
 * Standard page header: title (+ optional meta badge), one-line description,
 * actions on the right, and optional tabs underneath.
 */
const PageHeader = ({ title, badge, description, actions, tabs, className }) => (
    <header className={cn("space-y-4", !tabs && "border-b border-border pb-4", className)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold tracking-tight text-foreground">{title}</h1>
                    {badge && (
                        <span className="inline-flex h-5.5 items-center rounded-full border border-border bg-muted px-2 text-xs font-medium text-muted-foreground">
                            {badge}
                        </span>
                    )}
                </div>
                {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
            </div>
            {actions && (
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">{actions}</div>
            )}
        </div>
        {tabs}
    </header>
);

export default PageHeader;
