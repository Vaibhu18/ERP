const DEFAULT_HOME = "/dashboard";
const PUBLIC_PATHS = new Set(["/", "/login", "/register"]);

/**
 * Where to send a user after they sign in: the protected page they originally asked for
 * (saved by ProtectedRoutes in `location.state.from`), otherwise the dashboard.
 */
export const getPostLoginPath = (location) => {
    const from = location?.state?.from;
    if (!from?.pathname || PUBLIC_PATHS.has(from.pathname)) return DEFAULT_HOME;
    return `${from.pathname}${from.search || ""}${from.hash || ""}`;
};
