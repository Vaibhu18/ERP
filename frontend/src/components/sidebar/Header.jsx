import {
    SidebarHeader,
    SidebarTrigger,
    useSidebar,
} from "@/components/ui/sidebar";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import logoImg from "@/assets/logo.jpg";

const websiteName = import.meta.env.VITE_API_CLIENT_NAME || "vcode.dev";
const companyName = import.meta.env.VITE_API_POWERED_BY || "vcode.dev";

const Header = () => {
    const { state, isMobile } = useSidebar();
    const isCollapsed = state === "collapsed" && !isMobile;

    return (
        <SidebarHeader className="p-2 bg-background">
            <div
                className={cn(
                    "flex items-center w-full min-h-10 transition-all",
                    isCollapsed ? "justify-center px-0" : "justify-between gap-2 px-1",
                )}
            >
                {isCollapsed ? (
                    <Tooltip delayDuration={0}>
                        <TooltipTrigger asChild>
                            <div className="flex items-center justify-center size-8.5 rounded-lg bg-background transition-all cursor-pointer mx-auto">
                                <img
                                    src={logoImg}
                                    alt={`${websiteName} Logo`}
                                    className="w-full h-full object-contain"
                                />
                            </div>
                        </TooltipTrigger>
                        <TooltipContent
                            side="right"
                            align="center"
                            className="font-medium text-xs"
                        >
                            {websiteName}
                        </TooltipContent>
                    </Tooltip>
                ) : (
                    <>
                        <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
                            <div className="flex items-center justify-center size-9 rounded-lg bg-background p-0.5 border border-primary/10 shrink-0">
                                <img
                                    src={logoImg}
                                    alt={`${websiteName} Logo`}
                                    className="w-full h-full object-contain rounded-sm"
                                />
                            </div>
                            <div className="flex flex-col min-w-0 leading-tight">
                                <span className="font-bold text-[17px] tracking-tight bg-gradient-to-r from-pink-400 via-pink-500 to-red-500 bg-clip-text text-transparent">
                                    {websiteName}
                                </span>
                                <span className="text-[9px] font-medium text-sidebar-foreground/60 truncate uppercase tracking-wide">
                                    {companyName}
                                </span>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </SidebarHeader>
    );
};

export default Header;
