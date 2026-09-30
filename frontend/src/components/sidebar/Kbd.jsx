import { cn } from "@/lib/utils";

/** Keyboard key hint used in the sidebar's search button and menus. */
const Kbd = ({ className, children }) => (
    <kbd
        className={cn(
            "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-muted/40 px-1.5 font-sans text-[11px] font-medium text-muted-foreground",
            className,
        )}
    >
        {children}
    </kbd>
);

export default Kbd;
