import AppSidebar from "@/components/sidebar/AppSidebar";
import TopBar from "@/components/topbar/TopBar";
import LoadingPage from "@/components/reusables/LoadingPage";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useAuth } from "@/features/auth/authContext";
import { Navigate, Outlet, useLocation } from "react-router-dom";

/** App shell for signed-in users; signed-out visitors go to login, remembering the page they asked for. */
const ProtectedRoutes = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingPage />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar />
        <SidebarInset className="flex flex-1 flex-col min-w-0">
          <TopBar />
          <main className="flex-1 min-w-0 p-4 md:p-6 px-2 sm:px-3 md:px-4 overflow-y-auto rounded-md bg-foreground/7 dark:bg-sidebar m-1">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
};

export default ProtectedRoutes;
