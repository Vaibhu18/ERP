import {
    forwardRef,
    useCallback,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
} from "react";
import { AgGridReact } from "ag-grid-react";
import {
    ModuleRegistry,
    AllCommunityModule,
    themeQuartz,
    colorSchemeDark,
    colorSchemeLight,
} from "ag-grid-community";
import { useTheme } from "next-themes";
import { Search, RefreshCw, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "cn";

// Register AG Grid Community modules once globally
ModuleRegistry.registerModules([AllCommunityModule]);

/**
 * Reusable AG Grid component with integrated theming, quick filter search,
 * CSV export, refresh actions, and pagination.
 */
export const AgGridTable = forwardRef(
    (
        {
            rowData = [],
            columnDefs = [],
            defaultColDef: customDefaultColDef,
            isLoading = false,
            onRefresh,
            enableSearch = true,
            searchPlaceholder = "Search records...",
            enableExport = true,
            exportFileName = "table_export.csv",
            toolbarActions,
            title,
            pagination = true,
            pageSize = 10,
            pageSizeOptions = [10, 20, 50, 100],
            height = "520px",
            noRowsMessage = "No records found.",
            className,
            containerClassName,
            rowSelection = "single",
            animateRows = true,
            accentColor = "var(--primary)",
            ...props
        },
        ref
    ) => {
        const { resolvedTheme } = useTheme();
        const internalGridRef = useRef(null);
        const [quickFilterText, setQuickFilterText] = useState("");

        // Expose grid API to parent ref
        useImperativeHandle(ref, () => ({
            get api() {
                return internalGridRef.current?.api;
            },
            get gridRef() {
                return internalGridRef.current;
            },
            exportCsv: (fileName) => {
                internalGridRef.current?.api?.exportDataAsCsv({
                    fileName: fileName || exportFileName,
                });
            },
            setQuickFilter: (text) => {
                setQuickFilterText(text);
            },
            // Rows as the user currently sees them: after search, column filters and sorting
            getVisibleRows: () => {
                const api = internalGridRef.current?.api;
                if (!api) return null;
                const rows = [];
                api.forEachNodeAfterFilterAndSort((node) => {
                    if (node.data) rows.push(node.data);
                });
                return rows;
            },
            getSearchText: () => quickFilterText.trim(),
        }));

        // Export handler
        const handleExport = useCallback(() => {
            if (internalGridRef.current?.api) {
                internalGridRef.current.api.exportDataAsCsv({
                    fileName: exportFileName,
                });
            }
        }, [exportFileName]);

        // AG Grid theme driven by the app's CSS tokens (index.css), so it follows light/dark
        // automatically. The colour scheme part only sets native controls/scrollbars and the
        // derived shades (header, menus, inputs) for the active mode.
        const gridTheme = useMemo(() => {
            const isDark = resolvedTheme === "dark";

            return themeQuartz.withPart(isDark ? colorSchemeDark : colorSchemeLight).withParams({
                backgroundColor: "var(--card)",
                foregroundColor: "var(--foreground)",
                textColor: "var(--foreground)",
                subtleTextColor: "var(--muted-foreground)",
                borderColor: "var(--border)",
                headerBackgroundColor: isDark ? "var(--muted)" : { ref: "foregroundColor", mix: 0.02, onto: "backgroundColor" },
                headerTextColor: "var(--foreground)",
                headerFontWeight: 600,
                rowHoverColor: { ref: "foregroundColor", mix: isDark ? 0.04 : 0.03 },
                selectedRowBackgroundColor: { ref: "accentColor", mix: isDark ? 0.16 : 0.1 },
                menuBackgroundColor: "var(--popover)",
                menuTextColor: "var(--popover-foreground)",
                inputBackgroundColor: isDark ? "color-mix(in srgb, var(--input) 30%, transparent)" : "var(--background)",
                inputBorder: { color: "var(--input)" },
                borderRadius: 4,
                wrapperBorderRadius: 6,
                scrollbarWidth: 6,
                accentColor,
                fontFamily: "inherit",
                fontSize: "13px",
            });
        }, [resolvedTheme, accentColor]);

        // Default column behavior
        const defaultColDef = useMemo(
            () => ({
                sortable: true,
                filter: true,
                resizable: true,
                cellClass: "flex items-center",
                ...customDefaultColDef,
            }),
            [customDefaultColDef]
        );

        // Normalize rowSelection for AG Grid v36 compatibility
        const normalizedRowSelection = useMemo(() => {
            if (!rowSelection || rowSelection === "none") return undefined;
            if (typeof rowSelection === "string") {
                return {
                    mode: rowSelection === "multiple" ? "multiRow" : "singleRow",
                };
            }
            return rowSelection;
        }, [rowSelection]);

        const showToolbar = enableSearch || enableExport || onRefresh || toolbarActions || title;

        return (
            <div className={cn("w-full flex flex-col space-y-4", containerClassName)}>
                {/* Optional Toolbar */}
                {showToolbar && (
                    <div>
                        <CardContent className="p-0 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                {title && (
                                    <h3 className="text-sm font-bold text-foreground truncate shrink-0">
                                        {title}
                                    </h3>
                                )}

                                {enableSearch && (
                                    <div className="relative flex-1 max-w-md">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                        <Input
                                            placeholder={searchPlaceholder}
                                            value={quickFilterText}
                                            onChange={(e) => setQuickFilterText(e.target.value)}
                                            className="pl-9 h-10 text-xs bg-background/80"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Toolbar Buttons */}
                            <div className="w-full sm:w-auto shrink-0">
                                {toolbarActions ? (
                                    toolbarActions
                                ) : (
                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                        {onRefresh && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={onRefresh}
                                                disabled={isLoading}
                                                className="h-8.5 gap-1.5 cursor-pointer text-xs"
                                                title="Refresh table data"
                                            >
                                                <RefreshCw className={cn("size-3.5", isLoading && "animate-spin")} />
                                                <span className="hidden sm:inline">Refresh</span>
                                            </Button>
                                        )}

                                        {enableExport && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={handleExport}
                                                disabled={rowData.length === 0}
                                                className="h-8.5 gap-1.5 cursor-pointer text-xs"
                                                title="Export table data as CSV"
                                            >
                                                <Download className="size-3.5" />
                                                <span className="hidden sm:inline">Export CSV</span>
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </div>
                )}

                {/* AG Grid Container */}
                <Card className="border border-border/80 shadow-xs overflow-hidden bg-card rounded-md py-0">
                    <div
                        style={{ height: typeof height === "number" ? `${height}px` : height }}
                        className={cn("w-full relative", className)}
                    >
                        <AgGridReact
                            ref={internalGridRef}
                            theme={gridTheme}
                            rowData={rowData}
                            columnDefs={columnDefs}
                            defaultColDef={defaultColDef}
                            quickFilterText={quickFilterText}
                            pagination={pagination}
                            paginationPageSize={pageSize}
                            paginationPageSizeSelector={pageSizeOptions}
                            animateRows={animateRows}
                            rowSelection={normalizedRowSelection}
                            loading={isLoading}
                            overlayNoRowsTemplate={`<span class="text-sm font-medium text-muted-foreground p-4">${noRowsMessage}</span>`}
                            {...props}
                        />
                    </div>
                </Card>
            </div>
        );
    }
);

AgGridTable.displayName = "AgGridTable";

export default AgGridTable;
