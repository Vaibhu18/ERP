import ThemeProvider from "@/components/theme/ThemeProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/features/auth/authContext";
import { Toaster } from "@/components/ui/sonner";

const AppProviders = ({ children }) => {
    return (
        <ThemeProvider>
            <AuthProvider>
                <TooltipProvider>
                        {children}
                        <Toaster />
                </TooltipProvider>
            </AuthProvider>
        </ThemeProvider>
    );
};

export default AppProviders;
