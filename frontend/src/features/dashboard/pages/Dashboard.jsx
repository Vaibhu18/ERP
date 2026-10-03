import "@fontsource/noto-sans/latin-400.css";
import "@fontsource/noto-sans/latin-600.css";
import "@fontsource/noto-sans/latin-700.css";
import "@fontsource/noto-sans/latin-ext-400.css";
import "@fontsource/noto-sans/latin-ext-600.css";
import "@fontsource/noto-sans/latin-ext-700.css";
import { HiOutlineArrowPath } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/page/PageHeader";
import { DashboardProvider, useDashboard } from "../dashboardContext";
import ActivityFeed from "../components/ActivityFeed";
import AttentionPanel from "../components/AttentionPanel";
import { PeriodKpis, PositionKpis } from "../components/KpiSections";
import { ExpenseCard, InventoryCard, ProductionCard } from "../components/OperationsPanels";
import QuickActions from "../components/QuickActions";
import RangeFilter from "../components/RangeFilter";
import { AgeingCard, TopPartiesCard } from "../components/ReceivablePanels";
import { CashFlowChart, SalesPurchaseChart } from "../components/TrendCharts";
import {
    AdvancesCard,
    AttendanceChart,
    PayrollChart,
    PendingSalaryCard,
    TodayRosterCard,
    WorkforceKpis,
} from "../components/WorkforceSections";

const formatTime = (timestamp) =>
    new Date(timestamp).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

const DashboardHeader = () => {
    const { refresh, isLoading, updatedAt } = useDashboard();
    return (
        <PageHeader
            title="Dashboard"
            description="Live operational summary, production outputs, and plant financial metrics."
            actions={
                <>
                    <RangeFilter />
                    {updatedAt && (
                        <span className="hidden text-xs text-muted-foreground sm:inline">
                            Updated {formatTime(updatedAt)}
                        </span>
                    )}
                    <Button
                        type="button"
                        variant="outline"
                        onClick={refresh}
                        disabled={isLoading}
                        className="cursor-pointer"
                    >
                        <HiOutlineArrowPath className={isLoading ? "animate-spin" : ""} />
                        <span>Refresh</span>
                    </Button>
                </>
            }
        />
    );
};

/**
 * Section order: on a phone the reader sees what needs attention, the headline figures, quick actions, the
 * workforce position and recent activity before any chart. From `lg` up the order is the natural reading order of the layout.
 */
const DashboardView = () => (
    <div className="dash-theme mx-auto flex w-full max-w-400 flex-col gap-4 lg:gap-5">
        <DashboardHeader />

        <div className="order-4 lg:order-1">
            <QuickActions />
        </div>

        <div className="order-1 lg:order-2">
            <AttentionPanel />
        </div>

        <div className="order-2 lg:order-3">
            <PositionKpis />
        </div>

        <div className="order-3 lg:order-4">
            <PeriodKpis />
        </div>

        <div className="order-9 grid gap-4 lg:order-5 lg:grid-cols-2 lg:gap-5">
            <SalesPurchaseChart />
            <CashFlowChart />
        </div>

        <div className="order-5 lg:order-6">
            <WorkforceKpis />
        </div>

        <div className="order-6 grid gap-4 lg:order-7 lg:grid-cols-3 lg:gap-5">
            <TodayRosterCard />
            <PendingSalaryCard />
            <AdvancesCard />
        </div>

        <div className="order-10 grid gap-4 lg:order-8 lg:grid-cols-2 lg:gap-5">
            <AttendanceChart />
            <PayrollChart />
        </div>

        <div className="order-11 grid gap-4 lg:order-9 lg:grid-cols-3 lg:gap-5">
            <AgeingCard />
            <TopPartiesCard side="receivable" />
            <TopPartiesCard side="payable" />
        </div>

        <div className="order-12 grid gap-4 lg:order-10 lg:grid-cols-3 lg:gap-5">
            <InventoryCard />
            <ProductionCard />
            <ExpenseCard />
        </div>

        <div className="order-7 lg:order-11">
            <ActivityFeed />
        </div>
    </div>
);

const Dashboard = () => (
    <DashboardProvider>
        <DashboardView />
    </DashboardProvider>
);

export default Dashboard;
