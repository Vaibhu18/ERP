import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    HiOutlineArrowPath,
    HiOutlineArrowLeft,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineCheck,
    HiOutlineCube,
    HiOutlineSun,
    HiOutlineMoon,
    HiOutlineScale,
    HiOutlineTag,
    HiOutlineCalendar,
    HiOutlineClock,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
import DateFilter from "@/components/reusables/DateFilter";
import FilterBar from "@/components/page/FilterBar";
import { Button } from "@/components/ui/button";
import StatCard, { StatGrid } from "@/components/page/StatCard";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import { FormHeader, FormSection, FormActions } from "@/components/form/FormLayout";
import { FormLabel, FieldError } from "@/components/form/Field";

import { useProduction } from "../productionContext";
import { exportToExcel, describeDateRange } from "@/utils/excelExport";
import { errorFormatter } from "@/utils/errorFormatter";
import { getLast30DaysRange, formatDateToISO } from "@/utils/dateUtils";

export const ProductionPage = () => {
    const {
        products,
        productions,
        isProductionsLoading,
        getProductionList,
        addProduction,
        updateProduction,
        editingProduction,
        setEditingProduction,
    } = useProduction();

    // Today & Default Date Range (Last 30 Days)
    const today = useMemo(() => new Date(), []);
    const todayStr = useMemo(() => formatDateToISO(today), [today]);
    const defaultRange = useMemo(() => getLast30DaysRange(), []);

    // Filter & Tab states
    const [activeTab, setActiveTab] = useState("details"); // "details" | "add"
    const [dateRange, setDateRange] = useState(defaultRange);
    const { startDate, endDate } = dateRange;
    const [isExporting, setIsExporting] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form state for Add/Edit
    const [formData, setFormData] = useState({
        date: todayStr,
        productId: "",
        shift: "DAY",
        unit: "QTY",
        quantity: "",
        weight: "",
    });
    const [formErrors, setFormErrors] = useState({});

    const gridRef = useRef(null);

    // Product lookup map: productId -> Product Object
    const productMap = useMemo(() => {
        const map = new Map();
        products.forEach((p) => {
            const id = (p._id || p.id)?.toString();
            if (id) map.set(id, p);
        });
        return map;
    }, [products]);

    // Product options for select dropdown: all active products, plus the product of the entry being edited
    const productOptions = useMemo(() => {
        const currentPId = (editingProduction?.productId?._id || editingProduction?.productId || formData.productId)?.toString();
        return products.filter((p) => {
            const id = (p._id || p.id)?.toString();
            return p.isActive || id === currentPId;
        });
    }, [products, editingProduction, formData.productId]);

    // Fetch productions for the current date range
    const fetchProductionData = useCallback(
        async (customStart = startDate, customEnd = endDate) => {
            if (!customStart || !customEnd) {
                toast.error("Invalid Date Range", {
                    description: "Please select both From and To dates.",
                    style: { color: "#dc2626" },
                });
                return;
            }
            if (customStart > customEnd) {
                toast.error("Invalid Date Range", {
                    description: "From date must be before or equal to To date.",
                    style: { color: "#dc2626" },
                });
                return;
            }
            try {
                await getProductionList({ startDate: customStart, endDate: customEnd });
            } catch (err) {
                const { title, message } = errorFormatter(err);
                toast.error(title || "Failed to Load Productions", {
                    description: message,
                    style: { color: "#dc2626" },
                });
            }
        },
        [getProductionList, startDate, endDate]
    );

    // Initial load on mount with default last 30 days from today
    useEffect(() => {
        let isCancelled = false;
        const load = async () => {
            try {
                await getProductionList({
                    startDate: defaultRange.startDate,
                    endDate: defaultRange.endDate,
                });
            } catch (err) {
                if (!isCancelled) {
                    console.error("Failed to load production entries:", err);
                }
            }
        };

        load();

        return () => {
            isCancelled = true;
        };
    }, [getProductionList, defaultRange.startDate, defaultRange.endDate]);

    // Summary Statistics
    const stats = useMemo(() => {
        const totalEntries = productions.length;
        let totalQty = 0;
        let totalWeight = 0;
        let dayShifts = 0;
        let nightShifts = 0;

        productions.forEach((p) => {
            if (p.unit === "QTY") totalQty += Number(p.quantity || 0);
            if (p.unit === "WEIGHT") totalWeight += Number(p.weight || 0);
            if (p.shift === "DAY") dayShifts += 1;
            if (p.shift === "NIGHT") nightShifts += 1;
        });

        return { totalEntries, totalQty, totalWeight, dayShifts, nightShifts };
    }, [productions]);

    // Start editing an entry
    const handleStartEdit = useCallback(
        (prod) => {
            setEditingProduction(prod);
            const pId = (prod.productId?._id || prod.productId)?.toString() || "";
            const matchedProduct = productMap.get(pId);
            const dateVal = prod.date ? formatDateToISO(new Date(prod.date)) : todayStr;

            const currentUnit = prod.unit || matchedProduct?.unit || "QTY";
            setFormData({
                date: dateVal,
                productId: pId,
                shift: prod.shift || "DAY",
                unit: currentUnit,
                quantity: currentUnit === "QTY" && prod.quantity !== undefined ? String(prod.quantity) : "",
                weight: currentUnit === "WEIGHT" && prod.weight !== undefined ? String(prod.weight) : "",
            });
            setFormErrors({});
            setActiveTab("add");
        },
        [productMap, setEditingProduction, todayStr]
    );

    const handleCancelEdit = useCallback(() => {
        setEditingProduction(null);
        setFormData({
            date: todayStr,
            productId: "",
            shift: "DAY",
            unit: "QTY",
            quantity: "",
            weight: "",
        });
        setFormErrors({});
        setActiveTab("details");
    }, [setEditingProduction, todayStr]);

    // Update product selection and automatically lock unit to match product
    const handleProductSelect = (selectedId) => {
        const selectedProduct = productMap.get(selectedId);
        const unit = selectedProduct?.unit || "QTY";
        setFormData((prev) => ({
            ...prev,
            productId: selectedId,
            unit,
            quantity: unit === "QTY" ? prev.quantity : "",
            weight: unit === "WEIGHT" ? prev.weight : "",
        }));

        if (formErrors.productId) {
            setFormErrors((prev) => ({ ...prev, productId: undefined }));
        }
    };

    // Form Validation matching production.schema.js
    const validateForm = () => {
        const errors = {};

        if (!formData.date) {
            errors.date = "Production date is required.";
        }

        if (!formData.productId) {
            errors.productId = "Please select a product.";
        }

        if (!formData.shift || !["DAY", "NIGHT"].includes(formData.shift)) {
            errors.shift = "Shift must be DAY or NIGHT.";
        }

        if (formData.unit === "QTY") {
            const qtyNum = Number(formData.quantity);
            if (!formData.quantity || isNaN(qtyNum) || qtyNum <= 0) {
                errors.quantity = "Quantity must be greater than zero.";
            } else if (!Number.isInteger(qtyNum)) {
                errors.quantity = "Quantity must be a whole number for QTY items.";
            }
        } else if (formData.unit === "WEIGHT") {
            const wtNum = Number(formData.weight);
            if (!formData.weight || isNaN(wtNum) || wtNum <= 0) {
                errors.weight = "Weight must be greater than zero.";
            }
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    // Form Submission (Add or Update)
    const handleFormSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm()) return;

        setIsSubmitting(true);
        try {
            const payload = {
                date: formData.date,
                productId: formData.productId,
                shift: formData.shift,
                unit: formData.unit,
                ...(formData.unit === "QTY"
                    ? { quantity: Number(formData.quantity) }
                    : { weight: Number(formData.weight) }),
            };

            const selectedProdName = productMap.get(formData.productId)?.name || "Product";

            if (editingProduction) {
                const id = editingProduction._id || editingProduction.id;
                await updateProduction(id, payload);
                toast.success("Production Updated", {
                    description: `Production record for "${selectedProdName}" updated successfully.`,
                    style: { color: "#16a34a" },
                });
            } else {
                await addProduction(payload);
                toast.success("Production Logged", {
                    description: `New ${formData.shift} shift production for "${selectedProdName}" recorded.`,
                    style: { color: "#16a34a" },
                });
            }

            setFormData({
                date: todayStr,
                productId: "",
                shift: "DAY",
                unit: "QTY",
                quantity: "",
                weight: "",
            });
            setFormErrors({});
            setEditingProduction(null);
            setActiveTab("details");
            fetchProductionData();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Submission Failed", {
                description: message,
                style: { color: "#dc2626" },
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    // Apply / Reset in the date filter
    const handleDateRangeChange = (range) => {
        setDateRange(range);
        fetchProductionData(range.startDate, range.endDate);
    };

    // Excel Export
    const handleExportExcel = async () => {
        // Exactly what the table shows: date range + search, column filters and sort
        const visibleProductions = gridRef.current?.getVisibleRows?.() ?? productions;
        if (visibleProductions.length === 0) {
            toast.error("No production records to export");
            return;
        }

        setIsExporting(true);
        try {
            const rows = visibleProductions.map((p, index) => {
                const pId = (p.productId?._id || p.productId)?.toString();
                const matched = productMap.get(pId) || p.productId;
                return {
                    srNo: index + 1,
                    date: p.date,
                    productName: matched?.name || p.productName || "Unknown Product",
                    shift: p.shift === "NIGHT" ? "Night" : "Day",
                    quantity: p.unit === "QTY" ? Number(p.quantity ?? 0) : null,
                    weight: p.unit === "WEIGHT" ? Number(p.weight ?? 0) : null,
                };
            });

            await exportToExcel({
                columns: [
                    { header: "#", key: "srNo", type: "index" },
                    { header: "Date", key: "date", type: "date" },
                    { header: "Product Name", key: "productName" },
                    { header: "Shift", key: "shift", tone: (value) => (value === "Night" ? "info" : "warning") },
                    { header: "Produced (Pcs)", key: "quantity", type: "integer", total: true },
                    { header: "Produced (Kg)", key: "weight", type: "number", total: true },
                ],
                data: rows,
                sheetName: "Production Register",
                fileName: `Production_Register_${startDate}_to_${endDate}`,
                title: "Production Register",
                filters: [
                    { label: "Period", value: describeDateRange(startDate, endDate) },
                    { label: "Search", value: gridRef.current?.getSearchText?.() },
                ],
            });

            toast.success("Excel Export Ready", { description: `${rows.length} production records exported.` });
        } catch (err) {
            console.error("Production export error:", err);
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
                headerName: "Actions",
                field: "actions",
                width: 90,
                minWidth: 80,
                maxWidth: 100,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const prod = params.data;
                    if (!prod) return null;
                    return (
                        <div className="flex items-center gap-1.5 h-full">
                            <button
                                type="button"
                                onClick={() => handleStartEdit(prod)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary transition-colors cursor-pointer"
                                title="Edit Production Entry"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>
                        </div>
                    );
                },
            },
            {
                headerName: "Product Name",
                field: "productId",
                minWidth: 200,
                flex: 1.5,
                valueGetter: (params) => {
                    const prod = params.data?.productId;
                    const pId = (prod?._id || prod)?.toString();
                    const matched = productMap.get(pId);
                    return matched?.name || prod?.name || "Product Entry";
                },
                cellRenderer: (params) => {
                    const name = params.value || "Product Entry";
                    return (
                        <div className="flex items-center gap-2 h-full">
                            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                <HiOutlineCube className="w-4 h-4" />
                            </div>
                            <span className="font-semibold text-foreground text-xs truncate">{name}</span>
                        </div>
                    );
                },
            },
            {
                headerName: "Shift",
                field: "shift",
                width: 130,
                minWidth: 105,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const shift = params.value || "DAY";
                    const isDay = shift === "DAY";
                    return (
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 mt-2 rounded-md text-xs font-semibold select-none ${isDay
                                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25"
                                : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25"
                                }`}
                        >
                            {isDay ? <HiOutlineSun className="w-3.5 h-3.5" /> : <HiOutlineMoon className="w-3.5 h-3.5" />}
                            <span>{shift}</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Unit",
                field: "unit",
                width: 130,
                minWidth: 95,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const unit = params.value || "QTY";
                    const isQty = unit === "QTY";
                    return (
                        <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs mt-2 font-semibold select-none ${isQty
                                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25"
                                : "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25"
                                }`}
                        >
                            {isQty ? <HiOutlineTag className="w-3 h-3" /> : <HiOutlineScale className="w-3 h-3" />}
                            <span>{unit}</span>
                        </span>
                    );
                },
            },
            {
                headerName: "Output Produced",
                field: "output",
                width: 160,
                minWidth: 140,
                cellClass: "justify-center text-center font-bold text-xs flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                cellRenderer: (params) => {
                    const prod = params.data;
                    if (!prod) return null;
                    if (prod.unit === "QTY") {
                        return (
                            <span className="text-blue-600 dark:text-blue-400 font-bold">
                                {Number(prod.quantity || 0).toLocaleString("en-IN")} Pcs
                            </span>
                        );
                    }
                    return (
                        <span className="text-purple-600 dark:text-purple-400 font-bold">
                            {Number(prod.weight || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })} Kg
                        </span>
                    );
                },
            },
            {
                headerName: "Recorded At",
                field: "updatedAt",
                width: 180,
                minWidth: 120,
                cellClass: "justify-center text-center text-xs text-muted-foreground flex items-center justify-center",
                headerClass: "text-center flex items-center justify-center font-bold text-xs",
                valueFormatter: (params) => {
                    if (!params.value) return "-";
                    return new Date(params.value).toLocaleTimeString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                    });
                },
            },
        ],
        [handleStartEdit, productMap]
    );

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Production Register"
                badge={
                    startDate === defaultRange.startDate && endDate === defaultRange.endDate
                        ? "Last 30 Days"
                        : `${startDate} to ${endDate}`
                }
                description="Track daily machine shift logs, finished goods production outputs, and inventory increments."
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={(tab) => {
                            if (tab === "details" && editingProduction) handleCancelEdit();
                            setActiveTab(tab);
                        }}
                        items={[
                            { value: "details", label: "Production Logs", count: productions.length },
                            editingProduction
                                ? { value: "add", label: "Edit Production", status: "Editing" }
                                : { value: "add", label: "Add Production" },
                        ]}
                    />
                }
            />

            <StatGrid>
                <StatCard
                    label="Production Logs"
                    value={stats.totalEntries}
                    caption="Entries in date range"
                    icon={HiOutlineCalendar}
                    tone="neutral"
                />
                <StatCard
                    label="Total Output (Pcs)"
                    value={stats.totalQty.toLocaleString("en-IN")}
                    caption="Pieces produced"
                    icon={HiOutlineTag}
                    tone="info"
                />
                <StatCard
                    label="Total Output (Kg)"
                    value={`${stats.totalWeight.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Kg`}
                    caption="Kilograms manufactured"
                    icon={HiOutlineScale}
                    tone="purple"
                />
                <StatCard
                    label="Shifts"
                    value={`${stats.dayShifts} Day / ${stats.nightShifts} Night`}
                    caption="Batches by shift"
                    icon={HiOutlineClock}
                    tone="warning"
                />
            </StatGrid>

            {/* Tab 1: Production Details & Table */}
            {activeTab === "details" && (
                <div className="space-y-3">
                    <FilterBar>
                        <DateFilter className="contents" value={dateRange} onChange={handleDateRangeChange} />
                    </FilterBar>

                    {/* AG Grid Table with Responsive Toolbar */}
                    <AgGridTable
                        ref={gridRef}
                        rowData={productions}
                        columnDefs={columnDefs}
                        isLoading={isProductionsLoading}
                        enableSearch={true}
                        searchPlaceholder="Search production by product, shift, unit..."
                        enableExport={false}
                        height="calc(100vh - 350px)"
                        noRowsMessage="No production records found for the selected date range."
                        toolbarActions={
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                                {/* Row 1 on mobile: Refresh & Export Excel */}
                                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => fetchProductionData()}
                                        disabled={isProductionsLoading}
                                        className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                        title="Refresh Production Data"
                                    >
                                        <HiOutlineArrowPath className={`w-4 h-4 ${isProductionsLoading ? "animate-spin" : ""}`} />
                                        <span>Refresh</span>
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleExportExcel}
                                        disabled={isExporting || productions.length === 0}
                                        className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                        title="Export Production Logs to Excel"
                                    >
                                        {isExporting ? (
                                            <CgSpinner className="w-4 h-4 animate-spin text-primary" />
                                        ) : (
                                            <HiOutlineDocumentArrowDown className="w-4 h-4 text-primary" />
                                        )}
                                        <span>Export Excel</span>
                                    </Button>
                                </div>

                            </div>
                        }
                    />
                </div>
            )}

            {/* Tab 2: Add or Edit Production Form */}
            {activeTab === "add" && (
                <form onSubmit={handleFormSubmit} className="space-y-4 pb-8">
                    <FormHeader
                        title={editingProduction ? "Edit Production Record" : "Record Production Output"}
                        description="Log finished items manufactured during day or night shifts. Stock is updated in the store automatically."
                        actions={
                            <Button type="button" variant="outline" size="sm" onClick={handleCancelEdit} className="cursor-pointer">
                                <HiOutlineArrowLeft className="size-3.5" />
                                <span>Cancel & Back</span>
                            </Button>
                        }
                    />

                    <FormSection title="Production Details">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {/* Date */}
                            <div>
                                <FormLabel htmlFor="prodDate" required>
                                    Production Date
                                </FormLabel>
                                <Input
                                    id="prodDate"
                                    type="date"
                                    required
                                    value={formData.date}
                                    max={todayStr}
                                    onChange={(e) => {
                                        setFormData((prev) => ({ ...prev, date: e.target.value }));
                                        if (formErrors.date) setFormErrors((prev) => ({ ...prev, date: undefined }));
                                    }}
                                    aria-invalid={Boolean(formErrors.date)}
                                />
                                <FieldError>{formErrors.date}</FieldError>
                            </div>

                            {/* Shift */}
                            <div>
                                <FormLabel required>Production Shift</FormLabel>
                                <Select
                                    value={formData.shift}
                                    onValueChange={(val) => {
                                        setFormData((prev) => ({ ...prev, shift: val }));
                                        if (formErrors.shift) setFormErrors((prev) => ({ ...prev, shift: undefined }));
                                    }}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Select shift" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="DAY">
                                            <span className="flex items-center gap-2">
                                                <HiOutlineSun className="size-4 text-amber-500" />
                                                <span>Day shift</span>
                                                <span className="text-xs text-muted-foreground">Morning / daytime</span>
                                            </span>
                                        </SelectItem>
                                        <SelectItem value="NIGHT">
                                            <span className="flex items-center gap-2">
                                                <HiOutlineMoon className="size-4 text-indigo-500" />
                                                <span>Night shift</span>
                                                <span className="text-xs text-muted-foreground">Overnight</span>
                                            </span>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                                <FieldError>{formErrors.shift}</FieldError>
                            </div>

                            {/* Product */}
                            <div className="sm:col-span-2 lg:col-span-1">
                                <FormLabel required>Product Produced</FormLabel>
                                <Select value={formData.productId} onValueChange={handleProductSelect}>
                                    <SelectTrigger className="w-full" aria-invalid={Boolean(formErrors.productId)}>
                                        <SelectValue placeholder="Choose product from catalog..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {productOptions.length === 0 ? (
                                            <div className="p-3 text-center text-[13px] text-muted-foreground">
                                                No products found. Please add products first.
                                            </div>
                                        ) : (
                                            productOptions.map((p) => {
                                                const id = (p._id || p.id)?.toString();
                                                return (
                                                    <SelectItem key={id} value={id} textValue={p.name}>
                                                        <span className="flex w-full items-center justify-between gap-4">
                                                            <span className="font-medium text-foreground">
                                                                {p.name}
                                                                {!p.isActive && (
                                                                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">(Inactive)</span>
                                                                )}
                                                            </span>
                                                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                                                                {p.unit === "QTY" ? "Pcs" : "Kg"}
                                                            </span>
                                                        </span>
                                                    </SelectItem>
                                                );
                                            })
                                        )}
                                    </SelectContent>
                                </Select>
                                <FieldError>{formErrors.productId}</FieldError>
                            </div>
                        </div>
                    </FormSection>

                    <FormSection title="Output" description="The unit follows the selected product.">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {/* Unit (read-only) */}
                            <div>
                                <FormLabel className="text-muted-foreground">Measurement Unit</FormLabel>
                                <div className="flex h-10 items-center rounded-lg border border-input bg-muted/40 px-3 text-sm font-medium text-foreground">
                                    {formData.unit === "QTY" ? "Quantity (Pieces)" : "Weight (Kilograms)"}
                                </div>
                            </div>

                            {/* Quantity or weight */}
                            {formData.unit === "QTY" ? (
                                <div>
                                    <FormLabel htmlFor="prodQty" required>
                                        Manufactured Quantity (Pcs)
                                    </FormLabel>
                                    <Input
                                        id="prodQty"
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="e.g. 500"
                                        value={formData.quantity}
                                        onChange={(e) => {
                                            setFormData((prev) => ({ ...prev, quantity: e.target.value }));
                                            if (formErrors.quantity) setFormErrors((prev) => ({ ...prev, quantity: undefined }));
                                        }}
                                        aria-invalid={Boolean(formErrors.quantity)}
                                    />
                                    <FieldError>{formErrors.quantity}</FieldError>
                                </div>
                            ) : (
                                <div>
                                    <FormLabel htmlFor="prodWeight" required>
                                        Manufactured Weight (Kg)
                                    </FormLabel>
                                    <Input
                                        id="prodWeight"
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="e.g. 250.75"
                                        value={formData.weight}
                                        onChange={(e) => {
                                            setFormData((prev) => ({ ...prev, weight: e.target.value }));
                                            if (formErrors.weight) setFormErrors((prev) => ({ ...prev, weight: undefined }));
                                        }}
                                        aria-invalid={Boolean(formErrors.weight)}
                                    />
                                    <FieldError>{formErrors.weight}</FieldError>
                                </div>
                            )}
                        </div>

                        {/* Stock impact */}
                        {formData.productId && (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-[13px]">
                                <span className="block font-semibold text-emerald-800 dark:text-emerald-300">Stock update</span>
                                <span className="text-emerald-700 dark:text-emerald-400">
                                    Saving adds{" "}
                                    <strong>
                                        {formData.unit === "QTY" ? `${formData.quantity || 0} Pcs` : `${formData.weight || 0} Kg`}
                                    </strong>{" "}
                                    to store stock.
                                </span>
                            </div>
                        )}
                    </FormSection>

                    <FormActions className="rounded-xl border border-border bg-card px-5 py-3.5 shadow-2xs sm:px-6">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                // Editing: back to the saved values. New entry: clear the form.
                                if (editingProduction) {
                                    handleStartEdit(editingProduction);
                                    return;
                                }
                                setFormData({
                                    date: todayStr,
                                    productId: "",
                                    shift: "DAY",
                                    unit: "QTY",
                                    quantity: "",
                                    weight: "",
                                });
                                setFormErrors({});
                            }}
                            className="cursor-pointer px-4"
                        >
                            <HiOutlineArrowPath className="size-4" />
                            <span>Reset</span>
                        </Button>
                        <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                            {isSubmitting ? (
                                <>
                                    <CgSpinner className="size-4 animate-spin" />
                                    <span>{editingProduction ? "Updating..." : "Saving..."}</span>
                                </>
                            ) : (
                                <>
                                    <HiOutlineCheck className="size-4" />
                                    <span>{editingProduction ? "Update Record" : "Save Record"}</span>
                                </>
                            )}
                        </Button>
                    </FormActions>
                </form>
            )}
        </div>
    );
};

export default ProductionPage;
