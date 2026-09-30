import { Toaster as Sonner } from "sonner";
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * App-wide toast design (sonner, unstyled + our tokens) so every success / error / info message
 * looks the same from login onward: tinted icon badge, bold title, optional muted description.
 *
 * Usage stays plain sonner:
 *   toast.success("Customer created", { description: "Ramesh Patil was added to Farmers." });
 *   toast.error("Could not save bill", { description: message });
 * Titles: short, sentence case, no trailing "!". Put details in `description`.
 */

const TONES = {
    success: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    error: "bg-destructive/12 text-destructive",
    warning: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    info: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    loading: "bg-primary/10 text-primary",
};

const Badge = ({ tone, children }) => (
    <span className={cn("flex size-8 items-center justify-center rounded-full", TONES[tone])}>{children}</span>
);

const ICONS = {
    success: (
        <Badge tone="success">
            <CircleCheck className="size-4.5" strokeWidth={2.25} />
        </Badge>
    ),
    error: (
        <Badge tone="error">
            <CircleAlert className="size-4.5" strokeWidth={2.25} />
        </Badge>
    ),
    warning: (
        <Badge tone="warning">
            <TriangleAlert className="size-4.5" strokeWidth={2.25} />
        </Badge>
    ),
    info: (
        <Badge tone="info">
            <Info className="size-4.5" strokeWidth={2.25} />
        </Badge>
    ),
    loading: (
        <Badge tone="loading">
            <LoaderCircle className="size-4.5 animate-spin" strokeWidth={2.25} />
        </Badge>
    ),
    close: <X className="size-3.5" />,
};

// Coloured edge per type, matching the icon badge
const EDGE = "before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r-full";

export const Toaster = (props) => (
    <Sonner
        position="top-right"
        closeButton
        visibleToasts={4}
        duration={4500}
        gap={10}
        offset={16}
        mobileOffset={12}
        icons={ICONS}
        toastOptions={{
            unstyled: true,
            classNames: {
                toast: cn(
                    "group relative flex w-full items-start gap-3 overflow-hidden rounded-xl border border-border bg-popover py-3 pr-10 pl-3.5 text-popover-foreground shadow-lg shadow-black/5 sm:w-[372px] dark:shadow-black/40",
                    EDGE,
                ),
                // relative + fixed size: sonner centres its loading spinner absolutely inside this slot
                icon: "relative m-0 flex size-8 shrink-0 items-center justify-center",
                content: "flex min-w-0 flex-1 flex-col gap-0.5 pt-[5px]",
                title: "text-[13.5px] leading-5 font-semibold text-foreground",
                description: "text-[12.5px] leading-[18px] text-muted-foreground",
                closeButton:
                    "absolute top-2.5 right-2.5 flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-70 transition hover:bg-muted hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                actionButton:
                    "mt-2 inline-flex h-7 w-fit cursor-pointer items-center rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90",
                cancelButton:
                    "mt-2 inline-flex h-7 w-fit cursor-pointer items-center rounded-md border border-border px-2.5 text-xs font-medium text-foreground hover:bg-muted",
                success: "before:bg-emerald-500",
                error: "before:bg-destructive",
                warning: "before:bg-amber-500",
                info: "before:bg-sky-500",
                loading: "before:bg-primary",
            },
        }}
        {...props}
    />
);

export default Toaster;
