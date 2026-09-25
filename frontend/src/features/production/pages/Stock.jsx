import { useEffect, useMemo, useState, useRef } from "react";
import { toast } from "sonner";
import {
    HiOutlineArchiveBox,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlineCube,
    HiOutlineScale,
    HiOutlineTag,
    HiOutlineCheckCircle,
    HiOutlineExclamationTriangle,
    HiOutlineClock,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import { Button } from "@/components/ui/button";

import { useProduction } from "../productionContext";
import { exportToExcel } from "@/utils/excelExport";

export const StockPage = () => {
    const { stocks, isStocksLoading, getStockList } = useProduction();
    const [isExporting, setIsExporting] = useState(false);
    const gridRef = useRef(null);

    // Initial load of stock items on mount
    useEffect(() => {
        let isCancelled = false;
        const load = async () => {
            try {
                await getStockList();
            } catch (err) {
                if (!isCancelled) {
                    console.error("Failed to load store stock:", err);
                }
            }
        };

        load();

        return () => {
            isCancelled = true;
        };
    }, [getStockList]);

    // Top KPI Calculations
    const stats = useMemo(() => {
        const totalItems = stocks.length;
        let totalQty = 0;
        let totalWeight = 0;
        let lowOrOutStockCount = 0;

        stocks.forEach((item) => {
            const stockVal = Number(item.availableStock || 0);
            if (item.unit === "QTY") {
                totalQty += stockVal;
            } else if (item.unit === "WEIGHT") {
                totalWeight += stockVal;
            }

            if (stockVal <= 5) {
                lowOrOutStockCount += 1;
            }
        });

        return { totalItems, totalQty, totalWeight, lowOrOutStockCount };
    }, [stocks]);

    // Export Stock Ledger to Excel
    const handleExportExcel = async () => {
        if (stocks.length === 0) {
            toast.error("No stock records to export");
            return;
        }

        setIsExporting(true);
        try {
            const columns = [
                { header: "#", key: "srNo", width: 6 },
                { header: "Product Name", key: "productName", width: 28 },
                { header: "Measurement Unit", key: "unit", width: 16 },
                { header: "Available Stock", key: "availableStock", width: 18 },
                { header: "Inventory Status", key: "status", width: 16 },
                { header: "Last Updated", key: "updatedAt", width: 20 },
                { header: "Updated By", key: "updatedBy", width: 18 },
            ];

            const rows = stocks.map((item, index) => {
                const prod = item.productId || {};
                const stockVal = Number(item.availableStock || 0);
                const status =
                    stockVal <= 0
                        ? "Out of Stock"
                        : stockVal <= 10
                            ? "Low Stock"
                            : "In Stock";

                return {
                    srNo: index + 1,
                    productName: prod.name || "Unknown Product",
                    unit: item.unit || "QTY",
                    availableStock:
                        item.unit === "QTY"
                            ? `${stockVal.toLocaleString("en-IN")} Pcs`
                            : `${stockVal.toLocaleString("en-IN", { minimumFractionDigits: 2 })} Kg`,
                    status,
                    updatedAt: item.updatedAt
                        ? new Date(item.updatedAt).toLocaleString("en-IN")
                        : "-",
                    updatedBy: item.updatedBy?.name || "Admin",
                };
            });

            await exportToExcel({
                columns,
                data: rows,
                sheetName: "Stock Ledger",
                fileName: "Swara_Stock_Ledger",
                title: "SWARA ENTERPRISES - REAL-TIME STOCK LEDGER",
            });

            toast.success("Excel Export Ready", {
                description: "Downloaded Swara_Stock_Ledger.xlsx",
                style: { color: "#16a34a" },
            });
        } catch (err) {
            console.error("Stock export error:", err);
            toast.error("Export Failed", { description: "Unable to generate Excel file." });
        } finally {
            setIsExporting(false);
        }
    };

    // AG Grid Column Definitions
    const columnDefs = useMemo(
        () => [
            {
                headerName: "#",
                field: "index",
                valueGetter: (params) => (params.node ? params.node.rowIndex + 1 : ""),
                width: 55,
                minWidth: 50,
                maxWidth: 65,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "font-mono font-semibold text-muted-foreground text-center text-xs",
            },
            {
                headerName: "Product Name",
                field: "productId.name",
                minWidth: 220,
                flex: 1.5,
                cellRenderer: (params) => {
                    const prod = params.data?.productId || {};
                    const name = prod.name || "Product";
                    return (
                        <div className="flex items-center gap-2 h-full">
                            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                                <HiOutlineCube className="w-4 h-4" />
                            </div>
                            <span className="font-semibold text-foreground text-xs truncate">{name}</span>
                        </div>
                    );
                },
            },
            {
                headerName: "Measurement Unit",
                field: "unit",
                width: 190,
                minWidth: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const unit = params.value || "QTY";
                    const isQty = unit === "QTY";
                    return (
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold select-none ${isQty
                                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25"
                                : "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25"
                                }`}
                        >
                            {isQty ? <HiOutlineTag className="w-3 h-3" /> : <HiOutlineScale className="w-3 h-3" />}
                            <span>{isQty ? "QTY (Pieces)" : "WEIGHT (Kg)"}</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Available Stock",
                field: "availableStock",
                width: 170,
                minWidth: 150,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const val = Number(params.value || 0);
                    const unit = params.data?.unit || "QTY";
                    const isOut = val <= 0;

                    return (
                        <span
                            className={`font-bold text-sm ${isOut
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                                }`}
                        >
                            {unit === "QTY"
                                ? `${val.toLocaleString("en-IN")} Pcs`
                                : `${val.toLocaleString("en-IN", { minimumFractionDigits: 2 })} Kg`}
                        </span>
                    );
                },
            },
            {
                headerName: "Stock Status",
                field: "status",
                width: 155,
                minWidth: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const val = Number(params.data?.availableStock || 0);
                    if (val <= 0) {
                        return (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                                <span className="size-1.5 rounded-full bg-rose-500" />
                                <span>Out of Stock</span>
                            </span>
                        );
                    }
                    if (val <= 10) {
                        return (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                <span>Low Stock</span>
                            </span>
                        );
                    }
                    return (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            <span>In Stock</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Last Updated",
                field: "updatedAt",
                width: 170,
                minWidth: 150,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs text-muted-foreground",
                valueFormatter: (params) => {
                    if (!params.value) return "-";
                    return new Date(params.value).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    });
                },
            },
            {
                headerName: "Updated By",
                field: "updatedBy.name",
                width: 140,
                minWidth: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center text-xs",
                valueGetter: (params) => params.data?.updatedBy?.name || "Admin",
            },
        ],
        []
    );

    return (
        <div className="w-full space-y-4 p-1 pb-10">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center shrink-0 shadow-2xs">
                        <HiOutlineArchiveBox className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2 flex-wrap">
                            <span>Stock Ledger & Store Inventory</span>
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border/60">
                                {stocks.length} SKUs in Store
                            </span>
                        </h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Real-time warehouse inventory ledger, product-wise balance levels, stock indicators, and movement audit.
                        </p>
                    </div>
                </div>
            </div>

            {/* Top KPI Cards (Matching Payroll & Attendance style) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-border transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Store SKUs</span>
                        <div className="w-7 h-7 rounded-lg bg-slate-500/10 flex items-center justify-center">
                            <HiOutlineCube className="w-4 h-4 text-slate-500" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-foreground">{stats.totalItems}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Tracked products in warehouse</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-blue-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Stock (QTY)</span>
                        <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                            <HiOutlineTag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
                        {stats.totalQty.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Total Pieces available</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-purple-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Stock (Weight)</span>
                        <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
                            <HiOutlineScale className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-purple-600 dark:text-purple-400">
                        {stats.totalWeight.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Kg
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Kilograms in inventory</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-amber-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Stock Alerts</span>
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                            <HiOutlineExclamationTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
                        {stats.lowOrOutStockCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Low or Out of Stock SKUs</div>
                </div>
            </div>

            {/* Single Tab: AG Grid Table */}
            <AgGridTable
                ref={gridRef}
                rowData={stocks}
                columnDefs={columnDefs}
                isLoading={isStocksLoading}
                enableSearch={true}
                searchPlaceholder="Search stock by product name..."
                enableExport={false}
                height="calc(100vh - 350px)"
                noRowsMessage="No store stock records found. As production logs are added, inventory will populate automatically."
                toolbarActions={
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => getStockList()}
                            disabled={isStocksLoading}
                            className="flex-1 sm:flex-none h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                            title="Refresh Store Stock"
                        >
                            <HiOutlineArrowPath className={`w-4 h-4 ${isStocksLoading ? "animate-spin" : ""}`} />
                            <span>Refresh</span>
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleExportExcel}
                            disabled={isExporting || stocks.length === 0}
                            className="flex-1 sm:flex-none h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                            title="Export Stock Ledger to Excel"
                        >
                            {isExporting ? (
                                <CgSpinner className="w-4 h-4 animate-spin text-primary" />
                            ) : (
                                <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
                            )}
                            <span>Export Excel</span>
                        </Button>
                    </div>
                }
            />

            {/* Stock Legend Footer */}
            <div className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-card text-xs text-muted-foreground flex-wrap gap-3 shadow-2xs">
                <div className="flex items-center gap-4 flex-wrap">
                    <span className="font-semibold text-foreground text-[11px]">Legend:</span>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span>In Stock (&gt;10 units)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        <span>Low Stock (&le;10 units)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                        <span>Out of Stock (0 units)</span>
                    </div>
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <HiOutlineClock className="w-3.5 h-3.5" />
                    <span>Inventory credits automatically on approved production shift logs.</span>
                </div>
            </div>
        </div>
    );
};

export default StockPage;
