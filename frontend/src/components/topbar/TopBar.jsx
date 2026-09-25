import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { SidebarTrigger } from "../ui/sidebar";
import ThemeToggle from "../theme/ThemeToggle";
import { getRouteDetails } from "@/config/navigation";
import { HiChevronDown, HiOutlineArrowRightOnRectangle, HiOutlineShieldCheck, HiOutlineUser, } from "react-icons/hi2";
import { RiDashboardLine, RiCalendarLine, } from "react-icons/ri";
import { toast } from "sonner";

const TopBar = () => {
    const { user, logout } = useAuth();
    const { pathname } = useLocation();
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);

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

    const firstName = user?.name ? user.name.split(" ")[0] : "there";
    const userInitials = user?.name
        ? user.name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()
        : "U";

    // Formatted current date string
    const currentDate = new Date().toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
    });

    // Close dropdown on click outside or on Escape key
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setDropdownOpen(false);
            }
        };

        const handleEscape = (event) => {
            if (event.key === "Escape") {
                setDropdownOpen(false);
            }
        };

        if (dropdownOpen) {
            document.addEventListener("mousedown", handleClickOutside);
            document.addEventListener("keydown", handleEscape);
        }

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleEscape);
        };
    }, [dropdownOpen]);

    const handleLogout = async () => {
        try {
            setDropdownOpen(false);
            await logout();
            toast.success("Signed out successfully");
        } catch (err) {
            toast.error("Failed to logout", {
                description: err?.message || "An unexpected error occurred",
            });
        }
    };

    const RouteIcon = routeInfo?.icon;

    return (
        <header className="sticky top-0 z-30 flex h-12 w-full items-center justify-between bg-background/95 backdrop-blur-md px-3 sm:px-4 md:px-5 border-b border-border/50 shadow-2xs select-none">
            {/* ── LEFT SECTION: Dynamic Route Breadcrumb or Personalized Greeting ── */}
            <div className="flex items-center gap-2.5 min-w-0 mr-2">
                {isDashboard ? (
                    <div className="flex items-center gap-2 min-w-0 leading-tight">
                        <span className="font-bold text-[15px] sm:text-[17px] tracking-tight bg-gradient-to-r from-pink-400 via-pink-500 to-red-500 bg-clip-text text-transparent truncate">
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

            {/* ── RIGHT SECTION: Date Pill, Theme Toggle & User Profile ── */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                {/* Current Date Pill */}
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted/30 border border-border/40 text-xs font-medium text-muted-foreground">
                    <RiCalendarLine className="size-3.5 text-pink-500" />
                    <span className="text-[11px]">{currentDate}</span>
                </div>

                {/* Theme Toggle */}
                <ThemeToggle />

                {/* Vertical Divider */}
                <div className="h-5 w-px bg-border/70 hidden sm:block" />

                {/* User Profile Dropdown Trigger */}
                <div className="relative" ref={dropdownRef}>
                    <button
                        type="button"
                        onClick={() => setDropdownOpen((prev) => !prev)}
                        className={`group flex items-center gap-2 p-1 sm:px-2 sm:py-1 rounded-lg border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring ${dropdownOpen
                            ? "bg-muted/80 border-border shadow-xs"
                            : "border-transparent hover:bg-muted/50 hover:border-border/60"
                            }`}
                        aria-expanded={dropdownOpen}
                        aria-haspopup="true"
                    >
                        {/* Avatar Badge with User Initial */}
                        <div className="size-7.5 sm:size-8 rounded-lg bg-gradient-to-br from-rose-500/20 via-pink-500/15 to-red-500/20 text-rose-600 dark:text-rose-400 font-bold border border-rose-500/30 flex items-center justify-center text-xs shadow-2xs shrink-0">
                            {userInitials}
                        </div>

                        {/* Name and Role (Hidden on mobile) */}
                        <div className="hidden sm:flex flex-col text-left min-w-0 leading-tight">
                            <p className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-[110px] md:max-w-[140px]">
                                {user?.name || "Account"}
                            </p>
                            <p className="text-[10px] text-muted-foreground capitalize font-medium truncate">
                                {user?.role || "Member"}
                            </p>
                        </div>

                        {/* Chevron Indicator */}
                        <HiChevronDown
                            className={`size-3 text-muted-foreground transition-transform duration-200 group-hover:text-foreground shrink-0 ${dropdownOpen ? "rotate-180 text-foreground" : ""
                                }`}
                        />
                    </button>

                    {/* Dropdown Menu Modal */}
                    {dropdownOpen && (
                        <div className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-border/80 bg-card p-1.5 shadow-xl shadow-black/10 dark:shadow-black/30 backdrop-blur-md z-50 animate-in fade-in-50 zoom-in-95 duration-150">
                            {/* User Info Header */}
                            <div className="px-3 py-2.5 border-b border-border/60">
                                <p className="text-xs text-muted-foreground font-medium">Signed in as</p>
                                <p className="text-sm font-semibold text-foreground truncate mt-0.5">
                                    {user?.name || "Enterprise User"}
                                </p>
                                <p className="text-xs text-muted-foreground truncate">
                                    {user?.email || "user@enterprise.com"}
                                </p>
                                {user?.role && (
                                    <div className="mt-1.5">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 uppercase tracking-wide">
                                            <HiOutlineShieldCheck className="size-3" />
                                            {user.role}
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* Dropdown Actions */}
                            <div className="p-1 space-y-0.5">
                                <div className="flex items-center gap-2.5 px-2.5 py-1.5 text-xs text-muted-foreground">
                                    <HiOutlineUser className="size-4" />
                                    <span className="truncate">Profile & Workspace</span>
                                </div>

                                <div className="my-1 border-t border-border/50" />

                                {/* Logout Button */}
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 dark:hover:bg-red-500/15 transition-colors cursor-pointer text-left"
                                >
                                    <HiOutlineArrowRightOnRectangle className="size-4 shrink-0" />
                                    <span>Log out</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Sidebar Collapse/Expand Toggle */}
                <SidebarTrigger className="ml-0.5" />
            </div>
        </header>
    );
};

export default TopBar;