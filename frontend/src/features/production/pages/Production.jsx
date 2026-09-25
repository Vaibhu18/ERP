import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    HiOutlineCog6Tooth,
    HiOutlinePlus,
    HiOutlineArrowPath,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineCheck,
    HiOutlineXMark,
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import { useProduction } from "../productionContext";
import { exportToExcel } from "@/utils/excelExport";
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
    const [startDate, setStartDate] = useState(defaultRange.startDate);
    const [endDate, setEndDate] = useState(defaultRange.endDate);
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

    // Reset date range to last 30 days
    const handleResetFilter = () => {
        setStartDate(defaultRange.startDate);
        setEndDate(defaultRange.endDate);
        if (gridRef.current?.setQuickFilter) {
            gridRef.current.setQuickFilter("");
        }
        fetchProductionData(defaultRange.startDate, defaultRange.endDate);
        toast.info("Reset to default (Last 30 Days)");
    };

    // Excel Export
    const handleExportExcel = async () => {
        if (productions.length === 0) {
            toast.error("No production records to export");
            return;
        }

        setIsExporting(true);
        try {
            const columns = [
                { header: "#", key: "srNo", width: 6 },
                { header: "Date", key: "date", width: 14 },
                { header: "Product Name", key: "productName", width: 28 },
                { header: "Shift", key: "shift", width: 12 },
                { header: "Unit", key: "unit", width: 12 },
                { header: "Produced Quantity", key: "quantity", width: 18 },
                { header: "Produced Weight (Kg)", key: "weight", width: 20 },
            ];

            const rows = productions.map((p, index) => {
                const pId = (p.productId?._id || p.productId)?.toString();
                const matched = productMap.get(pId) || p.productId;
                return {
                    srNo: index + 1,
                    date: p.date ? new Date(p.date).toLocaleDateString("en-IN") : "-",
                    productName: matched?.name || p.productName || "Unknown Product",
                    shift: p.shift || "DAY",
                    unit: p.unit || "QTY",
                    quantity: p.unit === "QTY" ? p.quantity ?? 0 : "-",
                    weight: p.unit === "WEIGHT" ? p.weight ?? 0 : "-",
                };
            });

            await exportToExcel({
                columns,
                data: rows,
                sheetName: "Production Register",
                fileName: `Swara_Production_${startDate}_to_${endDate}`,
                title: `SWARA ENTERPRISES - PRODUCTION REGISTER (${startDate} to ${endDate})`,
            });

            toast.success("Excel Export Ready", {
                description: `Downloaded Swara_Production_${startDate}_to_${endDate}.xlsx`,
                style: { color: "#16a34a" },
            });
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
        <div className="w-full space-y-4 p-1 pb-10">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-500 flex items-center justify-center shrink-0 shadow-2xs">
                        <HiOutlineCog6Tooth className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2 flex-wrap">
                            <span>Production Register</span>
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border/60">
                                {startDate === defaultRange.startDate && endDate === defaultRange.endDate
                                    ? "Last 30 Days"
                                    : `${startDate} to ${endDate}`}
                            </span>
                        </h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Track daily machine shift logs, finished goods production outputs, and inventory increments.
                        </p>
                    </div>
                </div>
            </div>

            {/* Top KPI Cards (Matching Payroll & Attendance style) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-border transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Production Logs</span>
                        <div className="w-7 h-7 rounded-lg bg-slate-500/10 flex items-center justify-center">
                            <HiOutlineCalendar className="w-4 h-4 text-slate-500" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-foreground">{stats.totalEntries}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Entries in date range</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-blue-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Output (QTY)</span>
                        <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                            <HiOutlineTag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
                        {stats.totalQty.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Total Pieces produced</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-purple-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Output (Weight)</span>
                        <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
                            <HiOutlineScale className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-purple-600 dark:text-purple-400">
                        {stats.totalWeight.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Kg
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Kilograms manufactured</div>
                </div>

                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs hover:border-amber-500/30 transition-colors">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Shifts Breakdown</span>
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                            <HiOutlineClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                    </div>
                    <div className="mt-2 text-2xl font-bold text-foreground">
                        {stats.dayShifts}D / {stats.nightShifts}N
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">Day vs Night shift batches</div>
                </div>
            </div>

            {/* Segmented Navigation Tabs */}
            <div className="border-b border-border">
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => {
                            if (editingProduction) handleCancelEdit();
                            setActiveTab("details");
                        }}
                        className={`flex items-center gap-2 px-1 pb-3 pt-1 text-sm font-semibold border-b-2 transition-all cursor-pointer mr-3 ${activeTab === "details"
                            ? "border-primary text-primary"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <HiOutlineCalendar className="size-4" />
                        <span>Production Logs</span>
                        <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === "details"
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground"
                                }`}
                        >
                            {productions.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab("add")}
                        className={`flex items-center gap-2 px-1 pb-3 pt-1 text-sm font-semibold border-b-2 transition-all cursor-pointer ${activeTab === "add"
                            ? "border-primary text-primary"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        {editingProduction ? (
                            <>
                                <HiOutlinePencilSquare className="size-4" />
                                <span>Edit Production</span>
                                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400">
                                    Editing
                                </span>
                            </>
                        ) : (
                            <>
                                <HiOutlinePlus className="size-4" />
                                <span>Add Production</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Tab 1: Production Details & Table */}
            {activeTab === "details" && (
                <div className="space-y-3">
                    {/* Filter Bar (Date Range controls) */}
                    <div className="flex flex-wrap items-center gap-2.5 px-0 py-1">
                        {/* Date Range Inputs */}
                        <div className="flex items-center gap-1.5 bg-card border border-border/80 rounded-lg p-1 shadow-2xs">
                            <span className="text-[11px] font-semibold text-muted-foreground pl-1.5">From:</span>
                            <Input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="h-7 text-xs w-[130px] border-none bg-transparent shadow-none cursor-pointer"
                            />
                            <span className="text-[11px] font-semibold text-muted-foreground">To:</span>
                            <Input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="h-7 text-xs w-[130px] border-none bg-transparent shadow-none cursor-pointer"
                            />
                        </div>

                        {/* Apply / Refresh */}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => fetchProductionData(startDate, endDate)}
                            disabled={isProductionsLoading}
                            className="h-9 px-3 text-xs font-semibold gap-1.5 cursor-pointer shadow-2xs"
                        >
                            <HiOutlineArrowPath className={`w-3.5 h-3.5 ${isProductionsLoading ? "animate-spin" : ""}`} />
                            <span>Apply</span>
                        </Button>

                        {/* Reset */}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleResetFilter}
                            disabled={isProductionsLoading}
                            className="h-9 px-3 text-xs font-semibold gap-1.5 cursor-pointer shadow-2xs"
                            title="Reset to Last 30 Days"
                        >
                            <span>Reset</span>
                        </Button>
                    </div>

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

                                {/* Row 2 on mobile: Add Production takes full width */}
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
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
                                        setActiveTab("add");
                                    }}
                                    className="h-9 px-4 gap-1.5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto justify-center rounded-lg"
                                >
                                    <HiOutlinePlus className="w-4 h-4" />
                                    <span>Add Production</span>
                                </Button>
                            </div>
                        }
                    />
                </div>
            )}

            {/* Tab 2: Add or Edit Production Form */}
            {activeTab === "add" && (
                <div className="max-w-2xl mx-auto rounded-xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs space-y-6">
                    <div className="flex items-center justify-between border-b border-border/70 pb-3">
                        <div className="flex items-center gap-3">
                            <div className="size-9 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                                {editingProduction ? (
                                    <HiOutlinePencilSquare className="size-5" />
                                ) : (
                                    <HiOutlinePlus className="size-5" />
                                )}
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-foreground">
                                    {editingProduction ? "Edit Production Record" : "Record Production Output"}
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Log finished items manufactured during day or night shifts. Stock will be automatically updated in store.
                                </p>
                            </div>
                        </div>

                        {editingProduction && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleCancelEdit}
                                className="h-8 px-2.5 text-xs cursor-pointer gap-1"
                            >
                                <HiOutlineXMark className="w-3.5 h-3.5" />
                                <span>Cancel Edit</span>
                            </Button>
                        )}
                    </div>

                    <form onSubmit={handleFormSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Date Picker */}
                            <div>
                                <label htmlFor="prodDate" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                    Production Date <span className="text-red-500">*</span>
                                </label>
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
                                    className={`h-10 text-xs ${formErrors.date ? "border-red-500" : ""}`}
                                />
                                {formErrors.date && (
                                    <p className="mt-1 text-xs text-red-500 font-medium">{formErrors.date}</p>
                                )}
                            </div>

                            {/* Shift Selector */}
                            <div>
                                <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                    Production Shift <span className="text-red-500">*</span>
                                </label>
                                <Select
                                    value={formData.shift}
                                    onValueChange={(val) => {
                                        setFormData((prev) => ({ ...prev, shift: val }));
                                        if (formErrors.shift) setFormErrors((prev) => ({ ...prev, shift: undefined }));
                                    }}
                                >
                                    <SelectTrigger className="w-full h-10 text-xs">
                                        <SelectValue placeholder="Select Shift" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="DAY" className="text-xs">
                                            <div className="flex items-center gap-2">
                                                <HiOutlineSun className="w-4 h-4 text-amber-500" />
                                                <span className="font-semibold text-amber-600 dark:text-amber-400">
                                                    DAY Shift
                                                </span>
                                                <span className="text-muted-foreground text-[11px]">(Morning / Daytime)</span>
                                            </div>
                                        </SelectItem>
                                        <SelectItem value="NIGHT" className="text-xs">
                                            <div className="flex items-center gap-2">
                                                <HiOutlineMoon className="w-4 h-4 text-indigo-500" />
                                                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                                    NIGHT Shift
                                                </span>
                                                <span className="text-muted-foreground text-[11px]">(Overnight production)</span>
                                            </div>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Product Selector */}
                        <div>
                            <label className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                Product Produced <span className="text-red-500">*</span>
                            </label>
                            <Select value={formData.productId} onValueChange={handleProductSelect}>
                                <SelectTrigger className={`w-full h-10 text-xs ${formErrors.productId ? "border-red-500" : ""}`}>
                                    <SelectValue placeholder="Choose product from catalog..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {productOptions.length === 0 ? (
                                        <div className="p-3 text-center text-xs text-muted-foreground">
                                            No products found. Please add products first.
                                        </div>
                                    ) : (
                                        productOptions.map((p) => {
                                            const id = (p._id || p.id)?.toString();
                                            return (
                                                <SelectItem key={id} value={id} textValue={p.name} className="text-xs">
                                                    <div className="flex items-center justify-between w-full gap-4">
                                                        <span className="font-semibold text-foreground">
                                                            {p.name}
                                                            {!p.isActive && (
                                                                <span className="ml-1.5 text-[10px] text-muted-foreground font-normal">
                                                                    (Inactive)
                                                                </span>
                                                            )}
                                                        </span>
                                                        <span
                                                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${p.unit === "QTY"
                                                                ? "bg-blue-500/10 text-blue-600"
                                                                : "bg-purple-500/10 text-purple-600"
                                                                }`}
                                                        >
                                                            {p.unit}
                                                        </span>
                                                    </div>
                                                </SelectItem>
                                            );
                                        })
                                    )}
                                </SelectContent>
                            </Select>
                            {formErrors.productId && (
                                <p className="mt-1 text-xs text-red-500 font-medium">{formErrors.productId}</p>
                            )}
                        </div>

                        {/* Output Field: Quantity or Weight dynamically shown based on product unit */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Measurement Unit Display */}
                            <div>
                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                                    Measurement Unit
                                </label>
                                <div className="h-10 px-3 rounded-lg border border-border/80 bg-muted/30 flex items-center justify-between text-xs font-bold text-foreground">
                                    <span>{formData.unit === "QTY" ? "QTY (Pieces / Count)" : "WEIGHT (Kilograms)"}</span>
                                    <span
                                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${formData.unit === "QTY"
                                            ? "bg-blue-500/10 text-blue-600"
                                            : "bg-purple-500/10 text-purple-600"
                                            }`}
                                    >
                                        Locked to Product
                                    </span>
                                </div>
                            </div>

                            {/* Quantity or Weight input */}
                            <div>
                                {formData.unit === "QTY" ? (
                                    <>
                                        <label htmlFor="prodQty" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                            Manufactured Quantity (Pcs) <span className="text-red-500">*</span>
                                        </label>
                                        <Input
                                            id="prodQty"
                                            type="text"
                                            placeholder="e.g. 500"
                                            value={formData.quantity}
                                            onChange={(e) => {
                                                setFormData((prev) => ({ ...prev, quantity: e.target.value }));
                                                if (formErrors.quantity) setFormErrors((prev) => ({ ...prev, quantity: undefined }));
                                            }}
                                            className={`h-10 text-xs font-semibold ${formErrors.quantity ? "border-red-500" : ""}`}
                                        />
                                        {formErrors.quantity && (
                                            <p className="mt-1 text-xs text-red-500 font-medium">{formErrors.quantity}</p>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <label htmlFor="prodWeight" className="block text-xs font-semibold text-foreground/80 mb-1.5">
                                            Manufactured Weight (Kg) <span className="text-red-500">*</span>
                                        </label>
                                        <Input
                                            id="prodWeight"
                                            type="text"
                                            placeholder="e.g. 250.75"
                                            value={formData.weight}
                                            onChange={(e) => {
                                                setFormData((prev) => ({ ...prev, weight: e.target.value }));
                                                if (formErrors.weight) setFormErrors((prev) => ({ ...prev, weight: undefined }));
                                            }}
                                            className={`h-10 text-xs font-semibold ${formErrors.weight ? "border-red-500" : ""}`}
                                        />
                                        {formErrors.weight && (
                                            <p className="mt-1 text-xs text-red-500 font-medium">{formErrors.weight}</p>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Live Inventory Impact Note */}
                        {formData.productId && (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs flex items-center justify-between">
                                <div>
                                    <span className="font-bold text-emerald-800 dark:text-emerald-300 block">
                                        Inventory Auto-Sync
                                    </span>
                                    <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                                        Saving this log will instantly credit{" "}
                                        <strong>
                                            {formData.unit === "QTY"
                                                ? `${formData.quantity || 0} Pcs`
                                                : `${formData.weight || 0} Kg`}
                                        </strong>{" "}
                                        to active warehouse stock.
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Form Action Buttons */}
                        <div className="flex items-center justify-end gap-3 pt-3 border-t border-border/70">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setFormData({
                                        date: todayStr,
                                        productId: "",
                                        shift: "DAY",
                                        unit: "QTY",
                                        quantity: "",
                                        weight: "",
                                    });
                                    setFormErrors({});
                                    if (editingProduction) handleCancelEdit();
                                }}
                                className="h-9 px-4 text-xs font-semibold cursor-pointer"
                            >
                                Reset
                            </Button>

                            <Button
                                type="submit"
                                disabled={isSubmitting}
                                className="h-9 px-5 text-xs font-semibold bg-gradient-to-r from-red-600 via-rose-500 to-pink-600 hover:opacity-95 text-white shadow-xs cursor-pointer active:scale-98 disabled:opacity-60 gap-1.5"
                            >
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
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default ProductionPage;
