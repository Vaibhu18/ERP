import { cn } from "@/lib/utils";

/** Title block shared by every form: title (+ badge), description, actions on the right. */
export const FormHeader = ({ title, badge, description, actions, className }) => (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
        <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                {badge}
            </div>
            {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
);

/** Right-aligned form buttons (Cancel / Reset, then the primary action). */
export const FormActions = ({ className, children }) => (
    <div className={cn("flex flex-wrap items-center justify-end gap-2", className)}>{children}</div>
);

/**
 * Single-card form: header, body, footer with actions.
 * Pass `as="form"` plus onSubmit/noValidate to make the card itself the <form>.
 */
export const FormCard = ({ as: Comp = "div", title, badge, description, actions, footer, className, bodyClassName, children, ...props }) => (
    <Comp className={cn("overflow-hidden rounded-xl border border-border bg-card shadow-2xs", className)} {...props}>
        {title && (
            <FormHeader
                title={title}
                badge={badge}
                description={description}
                actions={actions}
                className="border-b border-border px-5 py-4 sm:px-6"
            />
        )}
        <div className={cn("space-y-4 p-5 sm:p-6", bodyClassName)}>{children}</div>
        {footer && (
            <FormActions className="border-t border-border bg-muted/40 px-5 py-3.5 sm:px-6">{footer}</FormActions>
        )}
    </Comp>
);

/** A titled group inside a multi-section form. */
export const FormSection = ({ title, description, icon: Icon, actions, className, bodyClassName, children }) => (
    <section className={cn("rounded-xl border border-border bg-card shadow-2xs", className)}>
        {title && (
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5 sm:px-6">
                <div className="min-w-0">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
                        {title}
                    </h3>
                    {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
                </div>
                {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
            </div>
        )}
        <div className={cn("space-y-4 p-5 sm:p-6", bodyClassName)}>{children}</div>
    </section>
);
