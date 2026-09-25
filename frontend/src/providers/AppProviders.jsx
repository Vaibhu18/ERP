import ThemeProvider from "@/components/theme/ThemeProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/features/auth/authContext";
import { Toaster } from "sonner";

const AppProviders = ({ children }) => {
    return (
        <ThemeProvider>
            <AuthProvider>
                <TooltipProvider>
                        {children}
                        <Toaster position="top-right" />
                </TooltipProvider>
            </AuthProvider>
        </ThemeProvider>
    );
};

export default AppProviders;
