import { useNavigate } from "react-router-dom";
import { SidebarFooter, useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger, } from "@/components/ui/tooltip";
import { RiLogoutBoxRLine } from "react-icons/ri";
import { useAuth } from "@/features/auth/authContext";
import { cn } from "@/lib/utils";

const Footer = () => {
    const navigate = useNavigate();
    const { user, logout } = useAuth();
    const { state, isMobile } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;

    const name = user?.name || user?.userName || user?.username || "Admin User";
    const email = user?.email || "";
    const role = user?.role ? user.role.toUpperCase() : "ADMIN";

    const initials =
        name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "SE";

    const handleLogout = async () => {
        try {
            await logout();
        } catch {
        }
        navigate("/login", { replace: true });
    };

    return (
        <SidebarFooter className="bg-background p-2">
            <div
                className={cn(
                    "flex items-center w-full transition-all",
                    isCollapsed ? "justify-center px-0" : "justify-between"
                )}
            >
                {isCollapsed ? (
                    <Tooltip delayDuration={0}>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                onClick={handleLogout}
                                aria-label={`Log out (${name})`}
                                className="group relative flex size-9 items-center justify-center rounded-full transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <div className="size-9 rounded-full bg-pink-500/15 border border-pink-500/50 flex items-center justify-center text-primary font-bold text-[11px] transition-transform duration-200 group-hover:scale-95 shadow-xs">
                                    {initials}
                                </div>

                                <div className="absolute inset-0 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center shadow-xs">
                                    <RiLogoutBoxRLine className="size-4 animate-in zoom-in-75 duration-150" />
                                </div>
                            </button>
                        </TooltipTrigger>
                        <TooltipContent
                            side="right"
                            align="center"
                            className="flex flex-col gap-0.5 px-2.5 py-1.5 text-xs shadow-md"
                        >
                            <span className="font-semibold text-background">{name}</span>
                            <span className="text-[10px] font-medium text-destructive pt-0.5 cursor-pointer" onClick={handleLogout}>Click to log out</span>
                        </TooltipContent>
                    </Tooltip>
                ) : (
                    <div className="flex items-center justify-between gap-2 w-full px-1.5 py-2 rounded-lg bg-pink-500/10 border border-sidebar-border/30">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="size-9 rounded-full bg-pink-500/15 border border-pink-500/50 flex items-center justify-center text-primary font-bold text-[11px] shrink-0">
                                {initials}
                            </div>
                            <div className="flex flex-col min-w-0 leading-tight">
                                <span
                                    className="text-[13px] font-semibold text-sidebar-foreground truncate"
                                    title={name}
                                >
                                    {name}
                                </span>
                                <span
                                    className="text-[10px] text-sidebar-foreground/80 truncate tracking-wider"
                                    title={email || role}
                                >
                                    {email || role}
                                </span>
                            </div>
                        </div>

                        <Tooltip delayDuration={200}>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="flex size-7 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/40 hover:bg-destructive/15 hover:text-destructive border border-transparent hover:border-destructive/25 transition-all cursor-pointer"
                                >
                                    <RiLogoutBoxRLine className="size-3.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                                Log out
                            </TooltipContent>
                        </Tooltip>
                    </div>
                )}
            </div>
        </SidebarFooter>
    );
};

export default Footer;
