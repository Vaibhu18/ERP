import { useAuth } from "@/features/auth/authContext";
import { Navigate, Outlet } from "react-router-dom";

const PublicRoutes = () => {
    const { isAuthenticated, isLoading } = useAuth();
    // if (isLoading) {
    //     return <LoadingPage message="Loading..." subtitle="Please wait a moment" />;
    // }

    if (isLoading) {
        return (
            <div>Loading...</div>
        )
    }

    if (isAuthenticated) {
        return <Navigate to="/dashboard" replace />;
    }

    return <Outlet />;
};

export default PublicRoutes;
