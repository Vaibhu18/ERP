import { Fragment, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import {
    SidebarContent,
    SidebarGroup,
    SidebarMenu,
    SidebarMenuItem,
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
import {
    NAVIGATIONS,
    getVisibleChildren,
    isItemActive,
    isPathActive,
} from "@/config/navigation";

const ITEM_BASE =
    "group/item flex w-full cursor-pointer items-center font-medium text-sidebar-foreground outline-hidden transition-colors select-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring";
const ITEM_ACTIVE =
    "bg-sidebar-active font-semibold text-sidebar-active-foreground hover:bg-sidebar-active hover:text-sidebar-active-foreground";
const ICON_MUTED = "text-sidebar-muted group-hover/item:text-sidebar-accent-foreground";

const GroupLabel = ({ children, isMobile }) => (
    <div
        className={cn(
            "flex items-center text-[11px] font-semibold tracking-[0.06em] text-sidebar-muted uppercase select-none",
            isMobile ? "h-6 px-3" : "h-5.5 px-2.5",
        )}
    >
        {children}
    </div>
);

/* ── Collapsed rail: icon buttons, tooltips, flyouts for modules with sub-pages ── */
const RailItem = ({ item, groupLabel, pathname, onNavigate }) => {
    const navigate = useNavigate();
    const Icon = item.icon;
    const children = getVisibleChildren(item);
    const active = isItemActive(pathname, item);
    const className = cn(
        "flex size-10 cursor-pointer items-center justify-center rounded-[10px] text-sidebar-muted outline-hidden transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        active && "bg-sidebar-active text-sidebar-active-foreground hover:bg-sidebar-active hover:text-sidebar-active-foreground",
    );

    if (!children.length) {
        return (
            <SidebarMenuItem>
                <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                        <Link
                            to={item.path}
                            onClick={onNavigate}
                            aria-label={item.title}
                            aria-current={active ? "page" : undefined}
                            className={className}
                        >
                            <Icon className="size-4.25" strokeWidth={1.75} />
                        </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="text-xs font-medium">
                        {item.title}
                    </TooltipContent>
                </Tooltip>
            </SidebarMenuItem>
        );
    }

    return (
        <SidebarMenuItem>
            <DropdownMenu>
                <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                            <button type="button" aria-label={item.title} className={className}>
                                <Icon className="size-4.25" strokeWidth={1.75} />
                            </button>
                        </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="text-xs font-medium">
                        {item.title}
                    </TooltipContent>
                </Tooltip>

                <DropdownMenuContent
                    side="right"
                    align="start"
                    sideOffset={12}
                    className="w-59 rounded-xl p-1.5 shadow-xl"
                >
                    <DropdownMenuLabel className="flex h-7.5 items-center justify-between px-2.5 py-0 text-[11px] font-semibold tracking-[0.06em] uppercase">
                        <span>{item.title}</span>
                        <span className="font-medium tracking-normal normal-case">{groupLabel}</span>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="mx-1 mt-0.5 mb-1" />
                    {children.map((child) => {
                        const childActive = isPathActive(pathname, child.path);
                        return (
                            <DropdownMenuItem
                                key={child.path}
                                onSelect={() => navigate(child.path)}
                                aria-current={childActive ? "page" : undefined}
                                className={cn(
                                    "h-8.5 cursor-pointer rounded-[7px] px-2.5 text-[12.5px]",
                                    childActive &&
                                        "bg-sidebar-active font-semibold text-sidebar-active-foreground focus:bg-sidebar-active focus:text-sidebar-active-foreground",
                                )}
                            >
                                {child.title}
                            </DropdownMenuItem>
                        );
                    })}
                </DropdownMenuContent>
            </DropdownMenu>
        </SidebarMenuItem>
    );
};

/* ── Expanded list item: direct link, or a module that opens its sub-pages ── */
const NavItem = ({ item, pathname, isOpen, onOpenChange, isMobile, onNavigate }) => {
    const Icon = item.icon;
    const children = getVisibleChildren(item);
    const active = isItemActive(pathname, item);
    const size = isMobile ? "h-11 gap-3.5 rounded-[10px] px-3 text-sm" : "h-8.5 gap-3 rounded-lg px-2.5 text-[13px]";
    const iconSize = isMobile ? "size-4.75" : "size-4.25";

    if (!children.length) {
        return (
            <SidebarMenuItem>
                <Link
                    to={item.path}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(ITEM_BASE, size, active && ITEM_ACTIVE)}
                >
                    <Icon className={cn(iconSize, "shrink-0", !active && ICON_MUTED)} strokeWidth={1.75} />
                    <span className="truncate">{item.title}</span>
                </Link>
            </SidebarMenuItem>
        );
    }

    return (
        <Collapsible asChild open={isOpen} onOpenChange={onOpenChange}>
            <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                    <button
                        type="button"
                        className={cn(ITEM_BASE, size, "text-left", active && "font-semibold text-sidebar-strong")}
                    >
                        <Icon
                            className={cn(iconSize, "shrink-0", active ? "text-sidebar-strong" : ICON_MUTED)}
                            strokeWidth={1.75}
                        />
                        <span className="flex-1 truncate">{item.title}</span>
                        <ChevronRight
                            className={cn(
                                "size-3.75 shrink-0 text-sidebar-muted/70 transition-transform duration-200",
                                isOpen && "rotate-90",
                            )}
                            strokeWidth={1.75}
                        />
                    </button>
                </CollapsibleTrigger>

                <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
                    <ul
                        className={cn(
                            "mt-px mb-1 flex flex-col gap-px border-l border-sidebar-border pl-2.75",
                            isMobile ? "ml-5.5" : "ml-4.75",
                        )}
                    >
                        {children.map((child) => {
                            const childActive = isPathActive(pathname, child.path);
                            return (
                                <li key={child.path} className="relative">
                                    {childActive && (
                                        <span className="absolute top-2 -left-3 h-4 w-0.5 rounded-full bg-sidebar-primary" />
                                    )}
                                    <Link
                                        to={child.path}
                                        onClick={onNavigate}
                                        aria-current={childActive ? "page" : undefined}
                                        className={cn(
                                            ITEM_BASE,
                                            "font-normal",
                                            isMobile ? "h-10 rounded-[9px] px-3 text-sm" : "h-8 rounded-[7px] px-2.5 text-[12.5px]",
                                            childActive && ITEM_ACTIVE,
                                        )}
                                    >
                                        <span className="truncate">{child.title}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </CollapsibleContent>
            </SidebarMenuItem>
        </Collapsible>
    );
};

const findActiveModule = (pathname) => {
    for (const group of NAVIGATIONS) {
        for (const item of group.items) {
            if (getVisibleChildren(item).length && isItemActive(pathname, item)) return item.title;
        }
    }
    return null;
};

const Content = () => {
    const { pathname } = useLocation();
    const { state, isMobile, setOpenMobile } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;

    // Modules the user opened or closed; the module holding the current page opens itself
    const activeModule = findActiveModule(pathname);
    const [openModules, setOpenModules] = useState(() => (activeModule ? { [activeModule]: true } : {}));
    const [prevActiveModule, setPrevActiveModule] = useState(activeModule);
    if (activeModule !== prevActiveModule) {
        setPrevActiveModule(activeModule);
        if (activeModule) setOpenModules((modules) => ({ ...modules, [activeModule]: true }));
    }

    const handleNavClick = () => {
        if (isMobile) setOpenMobile(false);
    };

    if (isCollapsed) {
        return (
            <SidebarContent className="items-center gap-0 px-0 pt-3 pb-2 group-data-[collapsible=icon]:overflow-y-auto">
                {NAVIGATIONS.map((group, gi) => (
                    <Fragment key={group.label}>
                        {gi > 0 && <div aria-hidden="true" className="my-2 h-px w-6 shrink-0 bg-sidebar-border" />}
                        <SidebarGroup className="items-center p-0">
                            <SidebarMenu aria-label={group.label} className="items-center gap-0.5">
                                {group.items.map((item) => (
                                    <RailItem
                                        key={item.title}
                                        item={item}
                                        groupLabel={group.hideLabel ? "" : group.label}
                                        pathname={pathname}
                                        onNavigate={handleNavClick}
                                    />
                                ))}
                            </SidebarMenu>
                        </SidebarGroup>
                    </Fragment>
                ))}
            </SidebarContent>
        );
    }

    return (
        <SidebarContent className={cn("pt-0.5 pb-2", isMobile ? "gap-2 px-3" : "gap-3.5 px-3")}>
            {NAVIGATIONS.map((group) => (
                <SidebarGroup key={group.label} className="gap-px p-0">
                    {!group.hideLabel && <GroupLabel isMobile={isMobile}>{group.label}</GroupLabel>}
                    <SidebarMenu aria-label={group.label} className="gap-px">
                        {group.items.map((item) => (
                            <NavItem
                                key={item.title}
                                item={item}
                                pathname={pathname}
                                isMobile={isMobile}
                                isOpen={Boolean(openModules[item.title])}
                                onOpenChange={(open) =>
                                    setOpenModules((modules) => ({ ...modules, [item.title]: open }))
                                }
                                onNavigate={handleNavClick}
                            />
                        ))}
                    </SidebarMenu>
                </SidebarGroup>
            ))}
        </SidebarContent>
    );
};

export default Content;
