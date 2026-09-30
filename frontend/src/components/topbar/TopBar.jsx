import { Link, useLocation } from "react-router-dom";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AccountMenuContent, UserAvatar } from "@/components/account/AccountMenu";
import { useCurrentUser } from "@/components/account/useCurrentUser";
import { ChevronDown, PanelLeftOpen } from "lucide-react";
import { useSidebar } from "../ui/sidebar";
import { getRouteDetails } from "@/config/navigation";
import { RiDashboardLine, RiCalendarLine, } from "react-icons/ri";

const TopBar = () => {
    const { pathname } = useLocation();
    const { setOpenMobile } = useSidebar();
    const { name, role, initials } = useCurrentUser();

    // Resolve current route details from navigation config
    const routeInfo = getRouteDetails(pathname);
    const isDashboard = pathname === "/dashboard" || !routeInfo;

    // Time-based dynamic greeting
    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return "Good morning";
        if (hour < 17) return "Good afternoon";
        return "Good evening";
    };

    const firstName = name.split(" ")[0];

    // Formatted current date string
    const currentDate = new Date().toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
    });

    const RouteIcon = routeInfo?.icon;

    return (
        <header className="sticky top-0 z-30 flex h-12 w-full items-center justify-between bg-background/95 backdrop-blur-md dark:bg-sidebar px-3 sm:px-4 md:px-5 select-none">
            {/* ── LEFT SECTION: Dynamic Route Breadcrumb or Personalized Greeting ── */}
            <div className="flex items-center gap-2.5 min-w-0 mr-2">
                {/* Mobile only: opens the sidebar drawer. On desktop the sidebar has its own collapse/expand buttons. */}
                <button
                    type="button"
                    onClick={() => setOpenMobile(true)}
                    aria-label="Open menu"
                    className="-ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-hidden transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 md:hidden"
                >
                    <PanelLeftOpen className="size-5" strokeWidth={1.75} />
                </button>
                {isDashboard ? (
                    <div className="flex items-center gap-2 min-w-0 leading-tight">
                        <span className="font-bold text-[15px] sm:text-[17px] tracking-tight text-foreground truncate">
                            {getGreeting()}, {firstName}
                        </span>
                    </div>
                ) : (
                    <nav
                        aria-label="Breadcrumb"
                        className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] min-w-0"
                    >
                        {/* Quick Dashboard link */}
                        <Link
                            to="/dashboard"
                            className="text-muted-foreground hover:text-foreground transition-colors hidden sm:flex items-center gap-1 shrink-0"
                            title="Go to Dashboard"
                        >
                            <RiDashboardLine className="size-3.5 text-muted-foreground" />
                            <span className="text-[11px] font-medium hidden md:inline">Dashboard</span>
                        </Link>

                        <span className="text-muted-foreground/40 hidden sm:inline">/</span>

                        {/* Navigation Group Name */}
                        {routeInfo?.group && (
                            <span className="text-muted-foreground text-[11px] sm:text-xs font-medium uppercase tracking-wider hidden md:inline truncate">
                                {routeInfo.group}
                            </span>
                        )}

                        {routeInfo?.group && (
                            <span className="text-muted-foreground/40 hidden md:inline">/</span>
                        )}

                        {/* Parent Module */}
                        {routeInfo?.parent && (
                            <>
                                <span className="text-muted-foreground font-medium text-xs sm:text-[13px] hidden sm:inline truncate">
                                    {routeInfo.parent}
                                </span>
                                <span className="text-muted-foreground/40 hidden sm:inline">/</span>
                            </>
                        )}

                        {/* Active Page with Module Icon */}
                        <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs sm:text-sm truncate">
                            {RouteIcon && (
                                <RouteIcon
                                    className={`size-4 ${routeInfo?.color || "text-primary"} shrink-0`}
                                />
                            )}
                            <span className="truncate">{routeInfo?.title || "Page"}</span>
                        </div>
                    </nav>
                )}
            </div>

            {/* ── RIGHT SECTION: Date Pill & User Profile ── */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                {/* Current Date Pill */}
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted/30 border border-border/40 text-xs font-medium text-muted-foreground">
                    <RiCalendarLine className="size-3.5 text-muted-foreground" />
                    <span className="text-[11px]">{currentDate}</span>
                </div>

                {/* Account menu — same menu as the sidebar footer */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            aria-label={`Account menu for ${name}`}
                            className="group flex h-9 cursor-pointer items-center gap-2 rounded-lg p-1 outline-hidden transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-muted sm:pr-2"
                        >
                            <UserAvatar initials={initials} className="size-7 text-[11px]" />
                            <span className="hidden min-w-0 flex-col text-left leading-tight sm:flex">
                                <span className="max-w-36 truncate text-[13px] font-semibold text-foreground">{name}</span>
                                <span className="truncate text-[11px] text-muted-foreground">{role}</span>
                            </span>
                            <ChevronDown
                                className="hidden size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180 sm:block"
                                strokeWidth={2}
                            />
                        </button>
                    </DropdownMenuTrigger>
                    <AccountMenuContent side="bottom" align="end" sideOffset={8} />
                </DropdownMenu>

            </div>
        </header>
    );
};

export default TopBar;