import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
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
import { cn } from "@/lib/utils";
import { CREATE_ACTIONS } from "@/config/navigation";
import Kbd from "./Kbd";

const ACTIONS_BY_SHORTCUT = Object.fromEntries(
    CREATE_ACTIONS.flatMap((group) => group.items).map((action) => [action.shortcut, action]),
);

/** The accent "+" button: every "add new record" flow in one menu. */
const CreateMenu = ({ collapsed, onNavigate }) => {
    const navigate = useNavigate();
    const { isMobile } = useSidebar();
    const [open, setOpen] = useState(false);

    const go = (path) => {
        setOpen(false);
        navigate(path);
        onNavigate?.();
    };

    // While the menu is open, a single letter jumps straight to that form
    const handleKeyDown = (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const action = ACTIONS_BY_SHORTCUT[event.key.toUpperCase()];
        if (action) {
            event.preventDefault();
            go(action.path);
        }
    };

    const trigger = (
        <DropdownMenuTrigger asChild>
            <button
                type="button"
                aria-label="Create new"
                className={cn(
                    "flex shrink-0 cursor-pointer items-center justify-center bg-sidebar-primary text-sidebar-primary-foreground shadow-xs outline-hidden transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
                    collapsed ? "size-10 rounded-[10px]" : isMobile ? "size-11 rounded-[10px]" : "size-9 rounded-lg",
                )}
            >
                <Plus className="size-4.25" strokeWidth={2.25} />
            </button>
        </DropdownMenuTrigger>
    );

    return (
        <DropdownMenu open={open} onOpenChange={setOpen}>
            {collapsed ? (
                <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>{trigger}</TooltipTrigger>
                    <TooltipContent side="right" className="text-xs">
                        Create new
                    </TooltipContent>
                </Tooltip>
            ) : (
                trigger
            )}

            <DropdownMenuContent
                side={collapsed ? "right" : "bottom"}
                align={collapsed ? "start" : "end"}
                sideOffset={collapsed ? 12 : 8}
                onKeyDown={handleKeyDown}
                className="w-72 rounded-xl p-1.5 shadow-xl"
            >
                <div className="flex h-9 items-center justify-between px-2.5">
                    <span className="text-[13px] font-semibold text-foreground">Create new</span>
                    <Kbd>Esc</Kbd>
                </div>
                <DropdownMenuSeparator className="mx-1 mt-0 mb-1" />

                {CREATE_ACTIONS.map((group) => (
                    <DropdownMenuGroup key={group.label} className="not-first-of-type:mt-1">
                        <DropdownMenuLabel className="flex h-6.5 items-center px-2.5 py-0 text-[11px] font-semibold tracking-[0.06em] uppercase">
                            {group.label}
                        </DropdownMenuLabel>
                        {group.items.map((action) => {
                            const Icon = action.icon;
                            return (
                                <DropdownMenuItem
                                    key={action.path}
                                    onSelect={() => go(action.path)}
                                    className="h-8.5 cursor-pointer gap-2.5 rounded-[7px] px-2.5 text-[13.5px]"
                                >
                                    <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
                                    <span className="flex-1">{action.title}</span>
                                    <Kbd>{action.shortcut}</Kbd>
                                </DropdownMenuItem>
                            );
                        })}
                    </DropdownMenuGroup>
                ))}

                <DropdownMenuSeparator className="mx-1 mt-1 mb-0" />
                <p className="px-2.5 pt-2 pb-1 text-[11.5px] text-muted-foreground">
                    Press a letter to jump straight to the form.
                </p>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

export default CreateMenu;
