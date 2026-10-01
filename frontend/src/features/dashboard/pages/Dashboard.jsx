import { RefreshCw } from "lucide-react";
import PageHeader from "@/components/page/PageHeader";
import { Button } from "@/components/ui/button";
import { getFinancialYearLabel } from "@/utils/dateUtils";
import { cn } from "@/lib/utils";
import { DashboardProvider, useDashboard } from "../dashboardContext";
import ActivityFeed from "../components/ActivityFeed";
import AttentionPanel from "../components/AttentionPanel";
import { PeriodKpis, PositionKpis } from "../components/KpiSections";
import { ExpenseCard, InventoryCard, ProductionCard } from "../components/OperationsPanels";
import QuickActions from "../components/QuickActions";
import RangeFilter from "../components/RangeFilter";
import { AgeingCard, TopPartiesCard } from "../components/ReceivablePanels";
import { CashFlowChart, SalesPurchaseChart } from "../components/TrendCharts";

const formatToday = () =>
    new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const formatTime = (timestamp) =>
    new Date(timestamp).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

const RefreshButton = () => {
    const { refresh, isLoading, updatedAt } = useDashboard();
    return (
        <div className="flex items-center gap-2">
            {updatedAt && <span className="hidden text-xs text-muted-foreground sm:inline">Updated {formatTime(updatedAt)}</span>}
            <Button
                type="button"
                variant="outline"
                onClick={refresh}
                disabled={isLoading}
                className="h-9 cursor-pointer gap-1.5 px-3 text-[13px]"
            >
                <RefreshCw className={cn("size-4", isLoading && "animate-spin")} aria-hidden="true" />
                Refresh
            </Button>
        </div>
    );
};

/**
 * Section order: on a phone the reader sees what needs attention, the headline figures, quick actions and
 * recent activity before any chart. From `lg` up the order is the natural reading order of the layout.
 */
const DashboardView = () => (
    <div className="mx-auto flex w-full max-w-400 flex-col gap-4 lg:gap-5">
        <PageHeader
            title="Dashboard"
            description={`${formatToday()} · ${getFinancialYearLabel()}`}
            actions={
                <>
                    <RangeFilter />
                    <RefreshButton />
                </>
            }
        />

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

        <div className="order-6 grid gap-4 lg:order-5 lg:grid-cols-2 lg:gap-5">
            <SalesPurchaseChart />
            <CashFlowChart />
        </div>

        <div className="order-7 grid gap-4 lg:order-6 lg:grid-cols-3 lg:gap-5">
            <AgeingCard />
            <TopPartiesCard side="receivable" />
            <TopPartiesCard side="payable" />
        </div>

        <div className="order-8 grid gap-4 lg:order-7 lg:grid-cols-3 lg:gap-5">
            <InventoryCard />
            <ProductionCard />
            <ExpenseCard />
        </div>

        <div className="order-5 lg:order-8">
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
