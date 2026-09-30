import { ChevronsUpDown, PanelLeftOpen } from "lucide-react";
import { SidebarFooter, useSidebar } from "@/components/ui/sidebar";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { AccountMenuContent, UserAvatar } from "@/components/account/AccountMenu";
import { useCurrentUser } from "@/components/account/useCurrentUser";
import { cn } from "@/lib/utils";

const Footer = () => {
    const { state, isMobile, toggleSidebar } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;
    const { name, role, initials } = useCurrentUser();

    const trigger = (
        <DropdownMenuTrigger asChild>
            {isCollapsed ? (
                <button
                    type="button"
                    aria-label={`Account menu for ${name}`}
                    className="flex size-10 cursor-pointer items-center justify-center rounded-[10px] outline-hidden transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                >
                    <UserAvatar initials={initials} className="size-8 text-xs" />
                </button>
            ) : (
                <button
                    type="button"
                    aria-label={`Account menu for ${name}`}
                    className={cn(
                        "flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2 text-left outline-hidden transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent",
                        isMobile ? "h-14 gap-3 px-2.5" : "h-13",
                    )}
                >
                    <UserAvatar initials={initials} className={isMobile ? "size-9 text-[13px]" : "size-8 text-xs"} />
                    <span className="flex min-w-0 flex-1 flex-col gap-px leading-tight">
                        <span className={cn("truncate font-semibold text-sidebar-strong", isMobile ? "text-[14.5px]" : "text-[13.5px]")}>
                            {name}
                        </span>
                        <span className="truncate text-xs text-sidebar-muted">{role}</span>
                    </span>
                    <ChevronsUpDown className="size-4 shrink-0 text-sidebar-muted" strokeWidth={1.75} />
                </button>
            )}
        </DropdownMenuTrigger>
    );

    return (
        <SidebarFooter
            className={cn(
                "shrink-0",
                isCollapsed
                    ? "items-center gap-1.5 px-0 pt-2 pb-3.5"
                    : "border-t border-sidebar-border px-3 pt-2.5 pb-3",
            )}
        >
            {isCollapsed && (
                <>
                    <Tooltip delayDuration={300}>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                onClick={toggleSidebar}
                                aria-label="Expand sidebar (Ctrl B)"
                                className="flex size-10 cursor-pointer items-center justify-center rounded-[10px] text-sidebar-muted outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                            >
                                <PanelLeftOpen className="size-4.5" strokeWidth={1.75} />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs">
                            Expand · Ctrl B
                        </TooltipContent>
                    </Tooltip>
                    <div aria-hidden="true" className="h-px w-6 bg-sidebar-border" />
                </>
            )}

            <DropdownMenu>
                {trigger}
                <AccountMenuContent
                    side={isCollapsed ? "right" : "top"}
                    align={isCollapsed ? "end" : "start"}
                    sideOffset={isCollapsed ? 12 : 8}
                    className={isCollapsed ? undefined : "w-(--radix-dropdown-menu-trigger-width) min-w-60"}
                />
            </DropdownMenu>
        </SidebarFooter>
    );
};

export default Footer;
