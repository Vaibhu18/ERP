import { useState, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
    HiOutlineCurrencyRupee,
    HiOutlineUserGroup,
    HiOutlineBuildingOffice2,
    HiOutlineUser,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlinePlus,
    HiOutlinePhone,
    HiOutlineMapPin,
    HiOutlineCheckCircle,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { Button } from "@/components/ui/button";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import { formatINR } from "@/utils/format";
import PageHeader from "@/components/page/PageHeader";
import { useAccount } from "../accountContext";
import { useCustomer } from "@/features/customer/customerContext";
import { exportToExcel } from "@/utils/excelExport";
import { formatDateToISO } from "@/utils/dateUtils";

// Dues filter buttons, as labelled on the page
const DUES_FILTER_LABELS = {
    all_dues: "All pending dues",
    farmers_due: "Farmers with dues",
    parties_due: "Parties with dues",
    all_customers: "All customers",
};

export const Payable = () => {
    const navigate = useNavigate();
    const { account, fetchAccount, isAccountLoading } = useAccount();
    const { customers, isLoading: isCustomersLoading, getCustomerList } = useCustomer();

    const [typeFilter, setTypeFilter] = useState("all_dues"); // "all_dues" | "farmers_due" | "parties_due" | "all_customers"
    const [isExporting, setIsExporting] = useState(false);
    const gridRef = useRef(null);

    // Refresh all data
    const handleRefresh = useCallback(async () => {
        try {
            await Promise.all([fetchAccount(), getCustomerList()]);
            toast.success("Payables data refreshed");
        } catch (error) {
            toast.error("Failed to refresh payables", {
                description: error?.message,
            });
        }
    }, [fetchAccount, getCustomerList]);

    // Derived statistics
    const stats = useMemo(() => {
        const withDues = customers.filter((c) => Number(c.payableAmount || 0) > 0);
        const farmersWithDues = withDues.filter((c) => c.customerType === "Farmer");
        const partiesWithDues = withDues.filter((c) => c.customerType === "Party");

        const totalPayable = customers.reduce(
            (acc, curr) => acc + Number(curr.payableAmount || 0),
            0
        );

        const farmerPayable = farmersWithDues.reduce(
            (acc, curr) => acc + Number(curr.payableAmount || 0),
            0
        );

        const partyPayable = partiesWithDues.reduce(
            (acc, curr) => acc + Number(curr.payableAmount || 0),
            0
        );

        const maxCreditor = withDues.length > 0
            ? [...withDues].sort((a, b) => Number(b.payableAmount || 0) - Number(a.payableAmount || 0))[0]
            : null;

        return {
            totalPayable,
            totalCreditors: withDues.length,
            farmersCount: farmersWithDues.length,
            farmerPayable,
            partiesCount: partiesWithDues.length,
            partyPayable,
            maxCreditor,
        };
    }, [customers]);

    // Filter row data based on selection
    const rowData = useMemo(() => {
        if (typeFilter === "farmers_due") {
            return customers.filter(
                (c) => c.customerType === "Farmer" && Number(c.payableAmount || 0) > 0
            );
        }
        if (typeFilter === "parties_due") {
            return customers.filter(
                (c) => c.customerType === "Party" && Number(c.payableAmount || 0) > 0
            );
        }
        if (typeFilter === "all_customers") {
            return customers;
        }
        // default "all_dues": all customers with payableAmount > 0
        return customers.filter((c) => Number(c.payableAmount || 0) > 0);
    }, [customers, typeFilter]);

    // Export Payables to Excel — exactly what the table shows (dues filter + search, column filters, sort)
    const handleExportExcel = useCallback(async () => {
        const visibleRows = gridRef.current?.getVisibleRows?.() ?? rowData;
        if (!visibleRows || visibleRows.length === 0) {
            toast.error("No payable records to export");
            return;
        }

        setIsExporting(true);
        try {
            const exportData = visibleRows.map((c, idx) => {
                const isFarmer = c.customerType === "Farmer";
                return {
                    sr: idx + 1,
                    customerType: c.customerType,
                    name: isFarmer ? c.farmerName : c.companyName,
                    owner: isFarmer ? "" : c.ownerName || "",
                    contact: c.contact,
                    due: Number(c.payableAmount || 0),
                    gstin: c.gstin || "",
                    address: c.address || "",
                    status: c.isActive ? "Active" : "Inactive",
                };
            });

            await exportToExcel({
                data: exportData,
                columns: [
                    { header: "#", key: "sr", type: "index" },
                    { header: "Customer Type", key: "customerType" },
                    { header: "Name", key: "name" },
                    { header: "Owner / Contact Person", key: "owner" },
                    { header: "Contact Number", key: "contact" },
                    {
                        header: "Payable Due (₹)",
                        key: "due",
                        type: "currency",
                        total: true,
                        tone: (value) => (Number(value) > 0 ? "danger" : undefined),
                    },
                    { header: "GSTIN", key: "gstin" },
                    { header: "Address", key: "address", width: 36 },
                    { header: "Status", key: "status", tone: (value) => (value === "Active" ? "success" : "neutral") },
                ],
                fileName: `Payables_Statement_${formatDateToISO(new Date())}`,
                sheetName: "Payables",
                title: "Payables Statement",
                filters: [
                    { label: "Showing", value: DUES_FILTER_LABELS[typeFilter] },
                    { label: "As of", value: new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });
            toast.success("Payables exported successfully");
        } catch (err) {
            toast.error("Export failed", { description: err.message });
        } finally {
            setIsExporting(false);
        }
    }, [rowData, typeFilter]);

    // Handle Quick Payment Disbursal -> Redirect to Transaction page with customer prefilled
    const handlePayCustomer = (customer) => {
        const custId = customer._id || customer.id;
        navigate(`/accounts/transactions?tab=add&type=Debit&custId=${custId}`);
    };

    // AG Grid Column Definitions
    const columnDefs = useMemo(() => {
        return [
            {
                headerName: "Sr",
                valueGetter: "node.rowIndex + 1",
                width: 55,
                minWidth: 50,
                maxWidth: 65,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "font-mono text-muted-foreground text-center text-xs",
            },
            {
                headerName: "Actions",
                field: "actions",
                width: 140,
                minWidth: 120,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const cust = params.data;
                    if (!cust) return null;
                    return (
                        <div className="flex items-center justify-center gap-1.5 h-full">
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => handlePayCustomer(cust)}
                                className="h-8 px-3 gap-1.5 text-[11px] font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                                title="Disburse payment / Record Debit"
                            >
                                <HiOutlinePlus className="w-3.5 h-3.5" />
                                <span>Pay Dues</span>
                            </Button>
                        </div>
                    );
                },
            },
            {
                headerName: "Customer Type",
                field: "customerType",
                width: 160,
                minWidth: 110,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const isFarmer = params.value === "Farmer";
                    return (
                        <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 mt-2 rounded-md text-xs font-semibold select-none ${isFarmer
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                                : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25"
                                }`}
                        >
                            {isFarmer ? <HiOutlineUser className="w-3.5 h-3.5" /> : <HiOutlineBuildingOffice2 className="w-3.5 h-3.5" />}
                            <span>{params.value}</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Customer / Vendor Name",
                field: "farmerName",
                minWidth: 220,
                flex: 1.5,
                valueGetter: (params) => {
                    const c = params.data;
                    if (!c) return "-";
                    return c.customerType === "Farmer" ? c.farmerName : c.companyName;
                },
                cellRenderer: (params) => {
                    const c = params.data;
                    if (!c) return null;
                    const isFarmer = c.customerType === "Farmer";
                    const title = isFarmer ? c.farmerName : c.companyName;
                    const subtitle = isFarmer ? `Farmer • ${c.contact}` : `Owner: ${c.ownerName || "-"} • GST: ${c.gstin || "N/A"}`;

                    return (
                        <div className="flex justify-start items-center h-full gap-2">
                            <div
                                className={`size-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${isFarmer
                                    ? " text-emerald-600 dark:text-emerald-400"
                                    : " text-blue-600 dark:text-blue-400"
                                    }`}
                            >
                                {isFarmer ? <HiOutlineUser className="size-4" /> : <HiOutlineBuildingOffice2 className="size-4" />}
                            </div>
                            <div className="min-w-0 flex flex-col justify-center h-full mt-2">
                                <div className="font-semibold text-foreground text-xs truncate -mb-2.5">{title}</div>
                                <div className="text-[11px] text-muted-foreground truncate">{subtitle}</div>
                            </div>
                        </div>
                    );
                },
            },
            {
                headerName: "Payable Due (₹)",
                field: "payableAmount",
                width: 180,
                minWidth: 140,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                sort: "desc",
                cellRenderer: (params) => {
                    const amt = Number(params.value || 0);
                    return (
                        <div className="flex items-center justify-center gap-1.5 h-full">
                            <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                                {amt.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                        </div>
                    );
                },
            },
            {
                headerName: "Contact",
                field: "contact",
                width: 140,
                minWidth: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs text-foreground",
                cellRenderer: (params) => {
                    if (!params.value) return "-";
                    return (
                        <a
                            href={`tel:${params.value}`}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                            <HiOutlinePhone className="w-3 h-3" />
                            <span>{params.value}</span>
                        </a>
                    );
                },
            },
            {
                headerName: "Address",
                field: "address",
                minWidth: 180,
                flex: 1,
                cellClass: "text-xs text-muted-foreground truncate",
                valueFormatter: (params) => params.value || "-",
            },
            {
                headerName: "Status",
                field: "isActive",
                width: 100,
                minWidth: 90,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const active = params.value !== false;
                    return (
                        <span
                            className={`inline-block mt-2 px-2 py-0.5 rounded-full text-xs font-bold ${active
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-muted text-muted-foreground border border-border"
                                }`}
                        >
                            {active ? "Active" : "Inactive"}
                        </span>
                    );
                },
            },
        ];
    }, []);

    const isLoading = isAccountLoading || isCustomersLoading;

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Payables"
                description="Manage business liabilities, vendor disbursements, and payments owed to farmers and suppliers."
                actions={
                    <>
                        <Button type="button" variant="outline" onClick={handleRefresh} disabled={isLoading} className="cursor-pointer">
                            <HiOutlineArrowPath className={isLoading ? "animate-spin" : ""} />
                            <span>Refresh</span>
                        </Button>
                        <Button
                            type="button"
                            onClick={() => navigate("/accounts/transactions?tab=add&type=Debit")}
                            className="cursor-pointer"
                        >
                            <HiOutlinePlus />
                            <span>Record Payment (Debit)</span>
                        </Button>
                    </>
                }
            />

            <StatGrid>
                <StatCard
                    label="Total Payable"
                    value={formatINR(stats.totalPayable)}
                    caption={`Across ${stats.totalCreditors} creditor accounts`}
                    icon={HiOutlineCurrencyRupee}
                    tone="danger"
                    highlight
                />
                <StatCard
                    label="Farmer Payables"
                    value={formatINR(stats.farmerPayable)}
                    caption={`${stats.farmersCount} farmers awaiting payment`}
                    icon={HiOutlineUser}
                    tone="info"
                />
                <StatCard
                    label="Party / Vendor Payables"
                    value={formatINR(stats.partyPayable)}
                    caption={`${stats.partiesCount} commercial suppliers`}
                    icon={HiOutlineBuildingOffice2}
                    tone="purple"
                />
                <StatCard
                    label="Highest Creditor"
                    value={stats.maxCreditor ? (stats.maxCreditor.customerType === "Farmer" ? stats.maxCreditor.farmerName : stats.maxCreditor.companyName) : "None"}
                    caption={formatINR(stats.maxCreditor?.payableAmount)}
                    icon={HiOutlineUserGroup}
                    tone="neutral"
                />
            </StatGrid>

            {/* Filter Selector & Table */}
            <div className="space-y-3">
                {/* Segmented Filter Pills */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setTypeFilter("all_dues")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${typeFilter === "all_dues"
                                ? "bg-primary text-primary-foreground shadow-2xs"
                                : "bg-muted/60 text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            All Pending Payables ({stats.totalCreditors})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTypeFilter("farmers_due")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${typeFilter === "farmers_due"
                                ? "bg-primary text-primary-foreground shadow-2xs"
                                : "bg-muted/60 text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            Farmers to Pay ({stats.farmersCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTypeFilter("parties_due")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${typeFilter === "parties_due"
                                ? "bg-primary text-primary-foreground shadow-2xs"
                                : "bg-muted/60 text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            Parties to Pay ({stats.partiesCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => setTypeFilter("all_customers")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${typeFilter === "all_customers"
                                ? "bg-primary text-primary-foreground shadow-2xs"
                                : "bg-muted/60 text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            All Vendors / Farmers ({customers.length})
                        </button>
                    </div>
                </div>

                {/* AG Grid Table for Payables */}
                <AgGridTable
                    ref={gridRef}
                    rowData={rowData}
                    columnDefs={columnDefs}
                    isLoading={isLoading}
                    enableSearch={true}
                    searchPlaceholder="Search creditors by name, contact, gstin, address..."
                    enableExport={false}
                    pagination={true}
                    pageSize={15}
                    pageSizeOptions={[10, 15, 25, 50, 100]}
                    height="calc(100vh - 360px)"
                    noRowsMessage="No payable records found for the selected filter."
                    toolbarActions={
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleExportExcel}
                                disabled={isExporting || rowData.length === 0}
                                className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer rounded-lg border-border/80 shadow-xs"
                                title="Export Payables Statement to Excel"
                            >
                                {isExporting ? (
                                    <CgSpinner className="w-4 h-4 animate-spin text-primary" />
                                ) : (
                                    <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
                                )}
                                <span>Export Statement</span>
                            </Button>
                        </div>
                    }
                />
            </div>
        </div>
    );
};

export default Payable;
