import {
    SidebarContent,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarMenuSub,
    SidebarMenuSubItem,
    SidebarMenuSubButton,
    useSidebar,
} from "@/components/ui/sidebar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { useCallback } from "react";
import { RiArrowRightSLine } from "react-icons/ri";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { NAVIGATIONS } from "@/config/navigation";

const Content = () => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { state, isMobile, setOpenMobile } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;

    const handleNavClick = useCallback(() => {
        if (isMobile) setOpenMobile(false);
    }, [isMobile, setOpenMobile]);

    const isActive = useCallback((path) => pathname === path, [pathname]);

    const isGroupActive = useCallback(
        (item) => {
            const prefix = item.basePath || item.path;
            if (prefix && (pathname === prefix || pathname.startsWith(`${prefix}/`)))
                return true;
            return item.children?.some((c) => pathname === c.path) ?? false;
        },
        [pathname],
    );

    return (
        <SidebarContent className="gap-0 py-2 px-2 group-data-[collapsible=icon]:px-1 overflow-x-hidden overflow-y-auto select-none scrollbar-none bg-background">
            {NAVIGATIONS.map((group, gi) => (
                <SidebarGroup
                    key={group.label}
                    className="p-0 mb-1 last:mb-0 group-data-[collapsible=icon]:mb-0"
                >
                    {/* Separator dot in collapsed mode */}
                    {gi > 0 && isCollapsed && (
                        <div className="w-4 h-px bg-sidebar-border/50 my-1.5 mx-auto" />
                    )}

                    {!isCollapsed && (
                        <SidebarGroupLabel className="text-[10px] font-semibold tracking-widest text-sidebar-foreground/35 uppercase px-2 mb-0.5 mt-2 select-none">
                            {group.label}
                        </SidebarGroupLabel>
                    )}

                    <SidebarMenu className="gap-0.5 flex flex-col items-center">
                        {group.items.map((item) => {
                            const hasChildren = Boolean(item.children?.length);
                            const parentActive = hasChildren
                                ? isGroupActive(item)
                                : isActive(item.path);
                            const Icon = item.icon;

                            /* ── COLLAPSED + HAS CHILDREN → Dropdown ── */
                            if (isCollapsed && hasChildren) {
                                return (
                                    <SidebarMenuItem
                                        key={item.title}
                                        className="flex justify-center w-full"
                                    >
                                        <DropdownMenu>
                                            <Tooltip delayDuration={0}>
                                                <TooltipTrigger asChild>
                                                    <DropdownMenuTrigger asChild>
                                                        <button
                                                            type="button"
                                                            aria-label={item.title}
                                                            className={cn(
                                                                "relative flex size-8.5 items-center justify-center rounded-lg transition-all cursor-pointer mx-auto outline-hidden",
                                                                parentActive
                                                                    ? "bg-foreground/5! hover:bg-foreground/7! text-sidebar-foreground font-semibold"
                                                                    : "text-sidebar-foreground/60 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground",
                                                            )}
                                                        >
                                                            {parentActive && (
                                                                <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full bg-primary" />
                                                            )}
                                                            <Icon
                                                                className={cn("size-4 shrink-0", item.color)}
                                                            />
                                                        </button>
                                                    </DropdownMenuTrigger>
                                                </TooltipTrigger>
                                                <TooltipContent
                                                    side="right"
                                                    className="text-xs font-medium"
                                                >
                                                    {item.title}
                                                </TooltipContent>
                                            </Tooltip>

                                            <DropdownMenuContent
                                                side="right"
                                                align="start"
                                                sideOffset={10}
                                                className="w-52 p-1.5 shadow-xl rounded-xl border border-border/80 bg-popover/95 backdrop-blur-md"
                                            >
                                                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground px-2 py-1.5 flex items-center justify-between font-semibold">
                                                    <span>{item.title}</span>
                                                    <Icon className={cn("size-3.5", item.color)} />
                                                </DropdownMenuLabel>
                                                <DropdownMenuSeparator className="my-1" />
                                                {item.children.map((child) => {
                                                    const ChildIcon = child.icon;
                                                    return (
                                                        <DropdownMenuItem
                                                            key={child.path}
                                                            onClick={() => {
                                                                navigate(child.path);
                                                                handleNavClick();
                                                            }}
                                                            className={cn(
                                                                "text-xs font-medium rounded-lg px-2.5 py-2 cursor-pointer flex items-center gap-2",
                                                                isActive(child.path)
                                                                    ? "bg-foreground/5! hover:bg-foreground/7! text-sidebar-foreground font-semibold"
                                                                    : "text-foreground/80",
                                                            )}
                                                        >
                                                            {ChildIcon && (
                                                                <ChildIcon className="size-3.5 text-muted-foreground shrink-0" />
                                                            )}
                                                            <span className="truncate flex-1">
                                                                {child.title}
                                                            </span>
                                                            {isActive(child.path) && (
                                                                <span className="ml-auto size-1.5 rounded-full bg-primary" />
                                                            )}
                                                        </DropdownMenuItem>
                                                    );
                                                })}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </SidebarMenuItem>
                                );
                            }

                            /* ── COLLAPSED + SINGLE ITEM ── */
                            if (isCollapsed) {
                                return (
                                    <SidebarMenuItem
                                        key={item.title}
                                        className="flex justify-center w-full"
                                    >
                                        <Tooltip delayDuration={0}>
                                            <TooltipTrigger asChild>
                                                <NavLink
                                                    to={item.path}
                                                    onClick={handleNavClick}
                                                    className={cn(
                                                        "relative flex size-8.5 items-center justify-center rounded-lg transition-all cursor-pointer mx-auto outline-hidden",
                                                        parentActive
                                                            ? "bg-foreground/5! hover:bg-foreground/7! text-sidebar-foreground font-semibold"
                                                            : "text-sidebar-foreground/60 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground",
                                                    )}
                                                >
                                                    {parentActive && (
                                                        <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full bg-primary" />
                                                    )}
                                                    <Icon className={cn("size-4 shrink-0", item.color)} />
                                                </NavLink>
                                            </TooltipTrigger>
                                            <TooltipContent
                                                side="right"
                                                className="text-xs font-medium"
                                            >
                                                {item.title}
                                            </TooltipContent>
                                        </Tooltip>
                                    </SidebarMenuItem>
                                );
                            }

                            /* ── EXPANDED + HAS CHILDREN → Collapsible ── */
                            if (hasChildren) {
                                return (
                                    <Collapsible
                                        key={item.title}
                                        asChild
                                        defaultOpen={parentActive}
                                        className="group/col w-full"
                                    >
                                        <SidebarMenuItem>
                                            <CollapsibleTrigger asChild>
                                                <SidebarMenuButton
                                                    tooltip={item.title}
                                                    className={cn(
                                                        "h-8 px-2.5 rounded-lg transition-all text-[13px] cursor-pointer justify-between w-full select-none",
                                                        parentActive
                                                            ? "bg-foreground/5! hover:bg-foreground/7! text-sidebar-foreground font-semibold"
                                                            : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/40",
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <Icon
                                                            className={cn("size-4 shrink-0", item.color)}
                                                        />
                                                        <span className="truncate font-semibold">
                                                            {item.title}
                                                        </span>
                                                    </div>
                                                    <RiArrowRightSLine className="size-3.5 text-sidebar-foreground/40 transition-transform duration-200 group-data-[state=open]/col:rotate-90 shrink-0" />
                                                </SidebarMenuButton>
                                            </CollapsibleTrigger>

                                            <CollapsibleContent className="data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down overflow-hidden">
                                                <SidebarMenuSub className="my-0.5 ml-4 pl-2.5 border-l border-sidebar-border/40 gap-0.5">
                                                    {item.children.map((child) => {
                                                        const ChildIcon = child.icon;
                                                        return (
                                                            <SidebarMenuSubItem key={child.path}>
                                                                <SidebarMenuSubButton
                                                                    asChild
                                                                    isActive={isActive(child.path)}
                                                                    className={cn(
                                                                        "h-7 px-2.5 rounded-md transition-colors cursor-pointer text-[11px]",
                                                                        isActive(child.path)
                                                                            ? "bg-foreground/5! hover:bg-foreground/7! text-sidebar-foreground font-semibold"
                                                                            : "text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/40",
                                                                    )}
                                                                >
                                                                    <NavLink
                                                                        to={child.path}
                                                                        onClick={handleNavClick}
                                                                        className="flex items-center justify-between w-full gap-2"
                                                                    >
                                                                        <div className="flex items-center gap-2 min-w-0">
                                                                            {ChildIcon && (
                                                                                <ChildIcon className="size-3.5 shrink-0 opacity-90" />
                                                                            )}
                                                                            <span className="truncate text-[13px]">
                                                                                {child.title}
                                                                            </span>
                                                                        </div>
                                                                        {isActive(child.path) && (
                                                                            <span className="size-1.5 rounded-full bg-primary shrink-0" />
                                                                        )}
                                                                    </NavLink>
                                                                </SidebarMenuSubButton>
                                                            </SidebarMenuSubItem>
                                                        );
                                                    })}
                                                </SidebarMenuSub>
                                            </CollapsibleContent>
                                        </SidebarMenuItem>
                                    </Collapsible>
                                );
                            }

                            /* ── EXPANDED + SINGLE ITEM ── */
                            return (
                                <SidebarMenuItem key={item.title} className="w-full">
                                    <SidebarMenuButton
                                        asChild
                                        isActive={parentActive}
                                        tooltip={item.title}
                                        className={cn(
                                            "h-8 px-2.5 rounded-lg transition-all text-[12px] cursor-pointer font-medium select-none",
                                            parentActive
                                                ? "bg-foreground/5! hover:bg-foreground/7! text-sidebar-foreground font-semibold"
                                                : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/40",
                                        )}
                                    >
                                        <NavLink
                                            to={item.path}
                                            onClick={handleNavClick}
                                            className="flex items-center gap-2.5 w-full"
                                        >
                                            <Icon className={cn("size-4 shrink-0", item.color)} />
                                            <span className="truncate flex-1">{item.title}</span>
                                            {parentActive && (
                                                <span className="size-1.5 rounded-full bg-primary shrink-0 mr-0.5" />
                                            )}
                                        </NavLink>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            );
                        })}
                    </SidebarMenu>
                </SidebarGroup>
            ))}
        </SidebarContent>
    );
};

export default Content;