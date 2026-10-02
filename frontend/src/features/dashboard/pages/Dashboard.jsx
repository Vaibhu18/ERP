import "@fontsource/noto-sans/latin-400.css";
import "@fontsource/noto-sans/latin-600.css";
import "@fontsource/noto-sans/latin-700.css";
import "@fontsource/noto-sans/latin-ext-400.css";
import "@fontsource/noto-sans/latin-ext-600.css";
import "@fontsource/noto-sans/latin-ext-700.css";
import { RefreshCw } from "lucide-react";
import logo from "@/assets/logo.jpg";
import { BRAND } from "@/config/brand";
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
import {
    AdvancesCard,
    AttendanceChart,
    PayrollChart,
    PendingSalaryCard,
    TodayRosterCard,
    WorkforceKpis,
} from "../components/WorkforceSections";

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

/** Letterhead like the bills: logo and company on the left, document title and controls on the right, accent rule below. */
const DashboardHeader = () => (
    <header>
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-3">
                <img src={logo} alt="" className="size-11 shrink-0 rounded-md object-contain" />
                <div className="min-w-0">
                    <p className="text-xl leading-tight font-bold text-primary">{BRAND.name}</p>
                    {BRAND.companyName !== BRAND.name && <p className="text-[13px] font-semibold text-foreground">{BRAND.companyName}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground">{formatToday()}</p>
                </div>
            </div>
            <div className="flex flex-col gap-1 md:items-end md:text-right">
                <h1 className="text-lg font-bold tracking-[0.08em] text-foreground uppercase">Dashboard</h1>
                <p className="text-xs text-muted-foreground">{getFinancialYearLabel()}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 md:justify-end">
                    <RangeFilter />
                    <RefreshButton />
                </div>
            </div>
        </div>
        <div className="mt-4 h-0.5 rounded-full bg-primary" aria-hidden="true" />
    </header>
);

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
