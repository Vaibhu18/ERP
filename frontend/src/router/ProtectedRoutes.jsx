import AppSidebar from "@/components/sidebar/AppSidebar";
import TopBar from "@/components/topbar/TopBar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAuth } from "@/features/auth/authContext";
import { Navigate, Outlet } from "react-router-dom";

const ProtectedRoutes = () => {
    const { isAuthenticated, isLoading } = useAuth();


    // if (isLoading) {
    //     return <LoadingPage message="Loading..." subtitle="Please wait a moment" />;
    // }

    if (isLoading) {
        return (
            <div>Loading...</div>
        )
    }

    return isAuthenticated ? <SidebarProvider>
        <div className="flex min-h-screen w-full bg-background">
            <AppSidebar />
            <SidebarInset className="flex flex-1 flex-col min-w-0">
                <TopBar />
                <main className="flex-1 min-w-0 p-4 md:p-6 px-2 sm:px-3 md:px-4 overflow-y-auto rounded-md bg-foreground/7 m-1">
                    <Outlet />
                </main>
            </SidebarInset>
        </div>
    </SidebarProvider> : (<Navigate to="/login" replace />)
};

export default ProtectedRoutes;
