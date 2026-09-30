import { cn } from "@/lib/utils";

/** Field label; `required` appends the standard asterisk. */
export const FormLabel = ({ required, className, children, ...props }) => (
    <label
        className={cn("mb-1.5 flex items-center gap-1 text-[13px] font-medium text-foreground", className)}
        {...props}
    >
        {children}
        {required && (
            <span aria-hidden="true" className="text-destructive">
                *
            </span>
        )}
    </label>
);

/** Validation message under a field; renders nothing when empty. */
export const FieldError = ({ className, children }) =>
    children ? (
        <p role="alert" className={cn("mt-1.5 text-xs font-medium text-destructive", className)}>
            {children}
        </p>
    ) : null;

/** Helper text under a field. */
export const FieldHint = ({ className, children }) => (
    <p className={cn("mt-1.5 text-xs text-muted-foreground", className)}>{children}</p>
);
