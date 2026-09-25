import { useAuth } from "@/features/auth/authContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const Dashboard = () => {
    const { logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        try {
            logout()
        } catch (err) {
            toast.error("Failed to logout", {
                description: err.message,
            })
        }
    }
    return (
        <div>
            <button onClick={handleLogout}>Logout</button>
        </div>
    )
}

export default Dashboard;