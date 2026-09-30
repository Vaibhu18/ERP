import { useAuth } from "@/features/auth/authContext";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import LoadingPage from "@/components/reusables/LoadingPage";
import { getPostLoginPath } from "./redirects";

/** Login / register pages: signed-in users go back to where they were headed (or the dashboard). */
const PublicRoutes = () => {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return <LoadingPage />;
    }

    if (isAuthenticated) {
        return <Navigate to={getPostLoginPath(location)} replace />;
    }

    return <Outlet />;
};

export default PublicRoutes;
