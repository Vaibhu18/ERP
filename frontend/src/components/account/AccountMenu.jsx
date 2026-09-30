import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/features/auth/authContext";
import { useCurrentUser } from "./useCurrentUser";
import { cn } from "@/lib/utils";
import { BRAND } from "@/config/brand";

const THEME_OPTIONS = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "Match system", icon: Monitor },
];

export const UserAvatar = ({ initials, className }) => (
    <span
        className={cn(
            "flex shrink-0 items-center justify-center rounded-full bg-sidebar-active font-bold text-sidebar-active-foreground",
            className,
        )}
    >
        {initials}
    </span>
);

/**
 * The account dropdown (identity, theme, log out) shared by the sidebar footer and the top bar.
 * Render inside a <DropdownMenu> next to its trigger.
 */
export const AccountMenuContent = ({ className, ...props }) => {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const { theme, setTheme } = useTheme();
    const { name, role, email, initials } = useCurrentUser();

    const handleLogout = async () => {
        try {
            await logout();
            toast.success("Signed out");
        } catch {
            // Session may already be gone; send the user to login regardless
        }
        navigate("/login", { replace: true });
    };

    return (
        <DropdownMenuContent className={cn("w-65 rounded-xl p-1.5 shadow-xl", className)} {...props}>
            <div className="flex items-center gap-2.5 px-2.5 pt-2 pb-2.5">
                <UserAvatar initials={initials} className="size-9 text-[13px]" />
                <div className="flex min-w-0 flex-col gap-px leading-tight">
                    <span className="truncate text-[13.5px] font-semibold text-foreground">{name}</span>
                    {email && <span className="truncate text-xs text-muted-foreground">{email}</span>}
                    <span className="truncate text-xs text-muted-foreground">
                        {role} · {BRAND.name}
                    </span>
                </div>
            </div>
            <DropdownMenuSeparator className="mx-1 mt-0 mb-1" />

            <div className="flex h-10 items-center justify-between gap-2 pr-1.5 pl-2.5 text-[13.5px]">
                <span>Theme</span>
                <div role="group" aria-label="Theme" className="flex gap-0.5 rounded-lg bg-muted p-0.5">
                    {THEME_OPTIONS.map((option) => {
                        const Icon = option.icon;
                        const selected = theme === option.value;
                        return (
                            <DropdownMenuItem
                                key={option.value}
                                aria-label={option.label}
                                aria-checked={selected}
                                role="menuitemradio"
                                onSelect={(event) => {
                                    event.preventDefault();
                                    setTheme(option.value);
                                }}
                                className={cn(
                                    "h-6.5 w-7.5 cursor-pointer justify-center rounded-md p-0 text-muted-foreground",
                                    selected && "bg-background text-foreground shadow-xs focus:bg-background dark:bg-muted dark:focus:bg-muted",
                                )}
                            >
                                <Icon className="size-3.75" strokeWidth={1.75} />
                            </DropdownMenuItem>
                        );
                    })}
                </div>
            </div>

            <DropdownMenuSeparator className="mx-1 my-1" />
            <DropdownMenuItem
                variant="destructive"
                onSelect={handleLogout}
                className="h-8.5 cursor-pointer gap-2.5 rounded-[7px] px-2.5 text-[13.5px]"
            >
                <LogOut className="size-4" strokeWidth={1.75} />
                Log out
            </DropdownMenuItem>

            <p className="px-2.5 pt-2 pb-1 text-[11px] text-muted-foreground">
                {BRAND.name} ERP · Powered by {BRAND.poweredBy}
            </p>
        </DropdownMenuContent>
    );
};
