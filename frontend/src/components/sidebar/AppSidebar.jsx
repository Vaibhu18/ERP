import { Sidebar } from "@/components/ui/sidebar";
import Header from "./Header";
import QuickActions from "./QuickActions";
import Content from "./Content";
import Footer from "./Footer";

const AppSidebar = () => {
    return (
        <Sidebar collapsible="icon" className="border-sidebar-border">
            <Header />
            <QuickActions />
            <Content />
            <Footer />
        </Sidebar>
    );
};

export default AppSidebar;
