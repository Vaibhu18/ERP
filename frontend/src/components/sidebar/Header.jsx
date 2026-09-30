import { PanelLeftClose } from "lucide-react";
import { SidebarHeader, useSidebar } from "@/components/ui/sidebar";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { getFinancialYearLabel } from "@/utils/dateUtils";
import { BRAND } from "@/config/brand";
import logoImg from "@/assets/logo.jpg";

const LogoTile = ({ className }) => (
    <span
        className={cn(
            "flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-sidebar-border bg-white dark:border-transparent",
            className,
        )}
    >
        <img src={logoImg} alt="" className="size-3/4 object-contain" />
    </span>
);

const Header = () => {
    const { state, isMobile, toggleSidebar, setOpenMobile } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;
    const fyLabel = getFinancialYearLabel();

    if (isCollapsed) {
        return (
            <SidebarHeader className="items-center px-0 pt-3.5 pb-0">
                <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                        <span className="flex size-10 items-center justify-center">
                            <LogoTile className="size-8.5" />
                        </span>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="text-xs">
                        {BRAND.name} · {fyLabel}
                        {BRAND.address && <span className="block opacity-75">{BRAND.address}</span>}
                    </TooltipContent>
                </Tooltip>
            </SidebarHeader>
        );
    }

    return (
        <SidebarHeader
            className={cn(
                "flex-row items-center gap-1 pb-2",
                isMobile ? "pt-3 pr-2 pl-4" : "px-3 pt-3",
            )}
        >
            <div className={cn("flex h-12 min-w-0 flex-1 items-center gap-2.5", !isMobile && "px-2")}>
                <LogoTile className={isMobile ? "size-9" : "size-8"} />
                <div className="flex min-w-0 flex-col gap-px leading-tight">
                    <span className="truncate text-[14.5px] font-bold tracking-tight text-sidebar-strong">
                        {BRAND.name}
                    </span>
                    <span className="truncate text-xs text-sidebar-muted" title={BRAND.address || undefined}>
                        {BRAND.address ? `${fyLabel} · ${BRAND.address}` : fyLabel}
                    </span>
                </div>
            </div>

            <button
                type="button"
                onClick={isMobile ? () => setOpenMobile(false) : toggleSidebar}
                aria-label={isMobile ? "Close menu" : "Collapse sidebar (Ctrl B)"}
                title={isMobile ? undefined : "Collapse sidebar (Ctrl B)"}
                className={cn(
                    "flex shrink-0 cursor-pointer items-center justify-center rounded-lg text-sidebar-muted outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    isMobile ? "size-11" : "size-8",
                )}
            >
                <PanelLeftClose className={isMobile ? "size-5" : "size-4.5"} strokeWidth={1.75} />
            </button>
        </SidebarHeader>
    );
};

export default Header;
