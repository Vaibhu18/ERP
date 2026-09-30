import { useAuth } from "@/features/auth/authContext";

/** Display details of the signed-in user, with sensible fallbacks. */
export const useCurrentUser = () => {
    const { user } = useAuth();
    const name = user?.name || user?.userName || user?.username || "Admin User";
    const role = user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : "Admin";
    const initials =
        name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "AU";
    return { name, role, email: user?.email || "", initials };
};
