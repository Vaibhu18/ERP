import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import CreateMenu from "./CreateMenu";
import CommandSearch from "./CommandSearch";
import Kbd from "./Kbd";

const MOD_KEY =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

/** Search / jump-to and the Create menu, directly under the sidebar header. */
const QuickActions = () => {
    const { state, isMobile, setOpenMobile } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;
    const [searchOpen, setSearchOpen] = useState(false);

    // Ctrl/⌘ + K toggles search from anywhere in the app
    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                setSearchOpen((open) => !open);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    const handleNavigate = () => {
        if (isMobile) setOpenMobile(false);
    };

    return (
        <div
            className={cn(
                "flex shrink-0 gap-2",
                isCollapsed ? "flex-col items-center gap-1.5 pt-3" : isMobile ? "px-4 pt-1 pb-3" : "px-3 pb-3",
            )}
        >
            {isCollapsed ? (
                <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                        <button
                            type="button"
                            onClick={() => setSearchOpen(true)}
                            aria-label={`Search or jump to (${MOD_KEY} K)`}
                            className="flex size-10 cursor-pointer items-center justify-center rounded-[10px] border border-sidebar-border bg-background dark:bg-sidebar-accent/50 text-sidebar-muted outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                        >
                            <Search className="size-4.5" strokeWidth={1.75} />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="text-xs">
                        Search · {MOD_KEY} K
                    </TooltipContent>
                </Tooltip>
            ) : (
                <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    aria-label={`Search or jump to (${MOD_KEY} K)`}
                    className={cn(
                        "flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-sidebar-border bg-background dark:bg-sidebar-accent/50 pr-1.5 pl-2.5 text-sidebar-muted shadow-2xs outline-hidden transition-colors hover:border-sidebar-muted/40 hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                        isMobile ? "h-11 rounded-[10px] text-[15px]" : "h-9 text-[13.5px]",
                    )}
                >
                    <Search className="size-4 shrink-0" strokeWidth={1.75} />
                    <span className="flex-1 text-left">Search</span>
                    {!isMobile && <Kbd>{MOD_KEY} K</Kbd>}
                </button>
            )}

            <CreateMenu collapsed={isCollapsed} onNavigate={handleNavigate} />
            <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} onNavigate={handleNavigate} />
        </div>
    );
};

export default QuickActions;
