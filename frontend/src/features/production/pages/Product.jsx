import { useState, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
    HiOutlineCube,
    HiOutlineArrowPath,
    HiOutlineArrowLeft,
    HiOutlineDocumentArrowDown,
    HiOutlinePencilSquare,
    HiOutlineTrash,
    HiOutlineCheck,
    HiOutlineExclamationTriangle,
    HiOutlineTag,
    HiOutlineScale,
    HiOutlineCheckCircle,
} from "react-icons/hi2";
import { CgSpinner } from "react-icons/cg";

import AgGridTable from "@/components/reusables/AgGridTable";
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
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import PageHeader from "@/components/page/PageHeader";
import PageTabs from "@/components/page/PageTabs";
import { FormHeader, FormSection, FormActions } from "@/components/form/FormLayout";
import { FormLabel, FieldError, FieldHint } from "@/components/form/Field";

import { useProduction } from "../productionContext";
import { exportToExcel } from "@/utils/excelExport";
import { formatDateToISO } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";

export const ProductPage = () => {
    const {
        products,
        isProductsLoading,
        getProductList,
        addProduct,
        updateProduct,
        toggleProductStatus,
        deleteProduct,
        editingProduct,
        setEditingProduct,
    } = useProduction();

    const [activeTab, setActiveTab] = useState("details"); // "details" | "add"
    const [isExporting, setIsExporting] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [togglingId, setTogglingId] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Add / Edit Form State
    const [formData, setFormData] = useState({
        name: "",
        unit: "QTY",
    });
    const [formErrors, setFormErrors] = useState({});

    const gridRef = useRef(null);

    // Sync form data when editingProduct changes
    const handleStartEdit = useCallback((product) => {
        setEditingProduct(product);
        setFormData({
            name: product.name || "",
            unit: product.unit || "QTY",
        });
        setFormErrors({});
        setActiveTab("add");
    }, [setEditingProduct]);

    const handleCancelEdit = useCallback(() => {
        setEditingProduct(null);
        setFormData({ name: "", unit: "QTY" });
        setFormErrors({});
        setActiveTab("details");
    }, [setEditingProduct]);

    // Summary Statistics
    const stats = useMemo(() => {
        const total = products.length;
        const active = products.filter((p) => p.isActive).length;
        const qtyCount = products.filter((p) => p.unit === "QTY").length;
        const weightCount = products.filter((p) => p.unit === "WEIGHT").length;
        return { total, active, qtyCount, weightCount };
    }, [products]);

    // Validate form according to product.schema.js
    const validateForm = () => {
        const errors = {};
        const trimmedName = formData.name.trim();

        if (!trimmedName) {
            errors.name = "Product name is required.";
        } else if (trimmedName.length < 2) {
            errors.name = "Product name must be at least 2 characters long.";
        } else if (!/^[A-Za-z0-9().-\s]+$/.test(trimmedName)) {
            errors.name = "Please enter a valid product name (alphanumeric, spaces, () . -).";
        }

        if (!formData.unit || !["QTY", "WEIGHT"].includes(formData.unit)) {
            errors.unit = "Please select a valid measurement unit (QTY or WEIGHT).";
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
                name: formData.name.trim(),
                unit: formData.unit,
            };

            if (editingProduct) {
                const id = editingProduct._id || editingProduct.id;
                await updateProduct(id, payload);
                toast.success("Product Updated", {
                    description: `Product "${payload.name}" updated successfully.`,
                    style: { color: "#16a34a" },
                });
            } else {
                await addProduct(payload);
                toast.success("Product Created", {
                    description: `New product "${payload.name}" registered in catalog.`,
                    style: { color: "#16a34a" },
                });
            }

            setFormData({ name: "", unit: "QTY" });
            setFormErrors({});
            setEditingProduct(null);
            setActiveTab("details");
            getProductList();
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

    // Toggle Active Status
    const handleToggleStatus = useCallback(async (product) => {
        const id = product._id || product.id;
        setTogglingId(id);
        try {
            await toggleProductStatus(id);
            toast.success("Status Updated", {
                description: `${product.name} is now ${product.isActive ? "Inactive" : "Active"}.`,
                style: { color: "#16a34a" },
            });
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Status Toggle Failed", {
                description: message,
                style: { color: "#dc2626" },
            });
        } finally {
            setTogglingId(null);
        }
    }, [toggleProductStatus]);

    // Delete Product
    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget._id || deleteTarget.id;
        setIsDeleting(true);
        try {
            await deleteProduct(id);
            toast.success("Product Deleted", {
                description: `Product "${deleteTarget.name}" deleted successfully.`,
                style: { color: "#16a34a" },
            });
            setDeleteTarget(null);
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Delete Failed", {
                description: message,
                style: { color: "#dc2626" },
            });
        } finally {
            setIsDeleting(false);
        }
    };

    // Excel Export
    const handleExportExcel = async () => {
        // Exactly what the table shows: search, column filters and sort
        const visibleProducts = gridRef.current?.getVisibleRows?.() ?? products;
        if (visibleProducts.length === 0) {
            toast.error("No products to export");
            return;
        }

        setIsExporting(true);
        try {
            const rows = visibleProducts.map((p, index) => ({
                srNo: index + 1,
                name: p.name || "",
                unit: p.unit === "WEIGHT" ? "Weight (Kg)" : "Quantity (Pcs)",
                status: p.isActive ? "Active" : "Inactive",
                createdAt: p.createdAt,
            }));

            await exportToExcel({
                columns: [
                    { header: "#", key: "srNo", type: "index" },
                    { header: "Product Name", key: "name" },
                    { header: "Measured In", key: "unit" },
                    { header: "Status", key: "status", tone: (value) => (value === "Active" ? "success" : "neutral") },
                    { header: "Created On", key: "createdAt", type: "date" },
                ],
                data: rows,
                sheetName: "Products",
                fileName: `Products_Catalog_${formatDateToISO(new Date())}`,
                title: "Product Catalog",
                filters: [{ label: "Search", value: gridRef.current?.getSearchText?.() }],
            });

            toast.success("Excel Export Ready", { description: `${rows.length} products exported.` });
        } catch (err) {
            console.error("Product export error:", err);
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
                width: 105,
                minWidth: 95,
                maxWidth: 120,
                sortable: false,
                filter: false,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const prod = params.data;
                    if (!prod) return null;
                    return (
                        <div className="flex items-center gap-1 h-full">
                            <button
                                type="button"
                                onClick={() => handleStartEdit(prod)}
                                className="p-1.5 rounded-md hover:bg-primary/10 text-primary transition-colors cursor-pointer"
                                title="Edit Product"
                            >
                                <HiOutlinePencilSquare className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(prod)}
                                className="p-1.5 rounded-md hover:bg-red-500/10 text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                                title="Delete Product"
                            >
                                <HiOutlineTrash className="w-4 h-4" />
                            </button>
                        </div>
                    );
                },
            },
            {
                headerName: "Product Name",
                field: "name",
                minWidth: 200,
                flex: 1.5,
                cellRenderer: (params) => {
                    const name = params.value || "Unnamed Product";
                    return (
                        <div className="flex items-center gap-2 h-full">
                            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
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
                width: 200,
                minWidth: 130,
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
                headerName: "Status",
                field: "isActive",
                width: 135,
                minWidth: 120,
                headerClass: "ag-header-center",
                cellClass: "text-center",
                cellRenderer: (params) => {
                    const prod = params.data;
                    if (!prod) return null;
                    const isActive = prod.isActive;
                    const isUpdating = togglingId === (prod._id || prod.id);

                    return (
                        <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleToggleStatus(prod)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold cursor-pointer transition-all active:scale-95 ${isActive
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20"
                                : "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 hover:bg-red-500/20"
                                }`}
                            title={isUpdating ? "Updating..." : isActive ? "Click to deactivate" : "Click to activate"}
                        >
                            {isUpdating && <CgSpinner className="w-3 h-3 animate-spin" />}
                            <span>{isActive ? "Active" : "Inactive"}</span>
                        </button>
                    );
                },
            },
            {
                headerName: "Created Date",
                field: "createdAt",
                width: 140,
                minWidth: 120,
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
        ],
        [handleStartEdit, handleToggleStatus, togglingId]
    );

    return (
        <div className="w-full space-y-4 pb-10">
            <PageHeader
                title="Products Management"
                badge={`Catalog (${products.length})`}
                description="Manage finished goods catalog, inventory measurement units, and product operational statuses."
                tabs={
                    <PageTabs
                        value={activeTab}
                        onChange={(tab) => {
                            if (tab === "details" && editingProduct) handleCancelEdit();
                            setActiveTab(tab);
                        }}
                        items={[
                            { value: "details", label: "Product Catalog", count: products.length },
                            editingProduct
                                ? { value: "add", label: "Edit Product", status: "Editing" }
                                : { value: "add", label: "Add Product" },
                        ]}
                    />
                }
            />

            <StatGrid>
                <StatCard
                    label="Total Products"
                    value={stats.total}
                    caption="Registered SKUs"
                    icon={HiOutlineCube}
                    tone="neutral"
                />
                <StatCard
                    label="Active Catalog"
                    value={stats.active}
                    caption="Ready for production & sales"
                    icon={HiOutlineCheckCircle}
                    tone="success"
                />
                <StatCard
                    label="Quantity Products"
                    value={stats.qtyCount}
                    caption="Measured in pieces"
                    icon={HiOutlineTag}
                    tone="info"
                />
                <StatCard
                    label="Weight Products"
                    value={stats.weightCount}
                    caption="Measured in kilograms"
                    icon={HiOutlineScale}
                    tone="purple"
                />
            </StatGrid>

            {/* Tab 1: Product Catalog Details */}
            {activeTab === "details" && (
                <AgGridTable
                    ref={gridRef}
                    rowData={products}
                    columnDefs={columnDefs}
                    isLoading={isProductsLoading}
                    enableSearch={true}
                    searchPlaceholder="Search product by name or unit..."
                    enableExport={false}
                    height="calc(100vh - 350px)"
                    noRowsMessage="No products found. Click '+ Add Product' to register your first item."
                    toolbarActions={
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                            {/* Row 1 on mobile: Refresh & Export Excel */}
                            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => getProductList()}
                                    disabled={isProductsLoading}
                                    className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                    title="Refresh Catalog Data"
                                >
                                    <HiOutlineArrowPath className={`w-4 h-4 ${isProductsLoading ? "animate-spin" : ""}`} />
                                    <span>Refresh</span>
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleExportExcel}
                                    disabled={isExporting || products.length === 0}
                                    className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer justify-center rounded-lg border-border/80 shadow-xs"
                                    title="Export Catalog to Excel"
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
            )}

            {/* Tab 2: Add or Edit Product Form */}
            {activeTab === "add" && (
                <form onSubmit={handleFormSubmit} className="space-y-4 pb-8">
                    <FormHeader
                        title={editingProduct ? `Edit Product: ${editingProduct.name}` : "Register New Product"}
                        description={
                            editingProduct
                                ? "Update product title or unit of measurement specifications."
                                : "Provide product designation and inventory measurement unit."
                        }
                        actions={
                            <Button type="button" variant="outline" size="sm" onClick={handleCancelEdit} className="cursor-pointer">
                                <HiOutlineArrowLeft className="size-3.5" />
                                <span>Cancel & Back</span>
                            </Button>
                        }
                    />

                    <FormSection title="Product Details">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {/* Product Name */}
                            <div>
                                <FormLabel htmlFor="productName" required>
                                    Product Name
                                </FormLabel>
                                <Input
                                    id="productName"
                                    type="text"
                                    placeholder="e.g. 500ml HDPE Bottle, 1-inch PVC Pipe, LDPE Film"
                                    value={formData.name}
                                    onChange={(e) => {
                                        setFormData((prev) => ({ ...prev, name: e.target.value }));
                                        if (formErrors.name) {
                                            setFormErrors((prev) => ({ ...prev, name: undefined }));
                                        }
                                    }}
                                    aria-invalid={Boolean(formErrors.name)}
                                />
                                {formErrors.name ? (
                                    <FieldError>{formErrors.name}</FieldError>
                                ) : (
                                    <FieldHint>
                                        Minimum 2 characters. Only letters, numbers, spaces, and (), . - characters are permitted.
                                    </FieldHint>
                                )}
                            </div>

                            {/* Measurement Unit */}
                            <div>
                                <FormLabel required>Unit of Measurement</FormLabel>
                                <Select
                                    value={formData.unit}
                                    onValueChange={(val) => {
                                        setFormData((prev) => ({ ...prev, unit: val }));
                                        if (formErrors.unit) {
                                            setFormErrors((prev) => ({ ...prev, unit: undefined }));
                                        }
                                    }}
                                >
                                    <SelectTrigger className="w-full" aria-invalid={Boolean(formErrors.unit)}>
                                        <SelectValue placeholder="Select measurement unit" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="QTY">
                                            <span className="flex items-center gap-2">
                                                <span>Quantity (Pcs)</span>
                                                <span className="text-xs text-muted-foreground">Whole numbers</span>
                                            </span>
                                        </SelectItem>
                                        <SelectItem value="WEIGHT">
                                            <span className="flex items-center gap-2">
                                                <span>Weight (Kg)</span>
                                                <span className="text-xs text-muted-foreground">Decimals allowed</span>
                                            </span>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                                <FieldError>{formErrors.unit}</FieldError>
                            </div>
                        </div>
                    </FormSection>

                    <FormActions className="rounded-xl border border-border bg-card px-5 py-3.5 shadow-2xs sm:px-6">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                // Editing: back to the saved values. New entry: clear the form.
                                if (editingProduct) {
                                    handleStartEdit(editingProduct);
                                    return;
                                }
                                setFormData({ name: "", unit: "QTY" });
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
                                    <span>{editingProduct ? "Updating..." : "Registering..."}</span>
                                </>
                            ) : (
                                <>
                                    <HiOutlineCheck className="size-4" />
                                    <span>{editingProduct ? "Update Product" : "Save Product"}</span>
                                </>
                            )}
                        </Button>
                    </FormActions>
                </form>
            )}

            {/* Delete Confirmation Alert Dialog */}
            <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent className="border border-border bg-card">
                    <AlertDialogHeader>
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-full bg-red-100 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                                <HiOutlineExclamationTriangle className="size-5" />
                            </div>
                            <AlertDialogTitle className="text-foreground font-bold">
                                Delete Product Confirmation
                            </AlertDialogTitle>
                        </div>
                        <AlertDialogDescription className="text-xs text-muted-foreground space-y-2 pt-1">
                            <span>
                                Are you sure you want to delete{" "}
                                <strong className="text-foreground">{deleteTarget?.name}</strong>?
                            </span>
                            <span className="block bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 p-2.5 rounded-md mt-2">
                                <strong>Warning:</strong> Soft-deleting this product will remove it from active production selection and store lists.
                            </span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex flex-row items-center justify-end gap-2">
                        <AlertDialogCancel disabled={isDeleting} className="cursor-pointer text-xs h-9">
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            disabled={isDeleting}
                            className="cursor-pointer text-xs h-9 bg-rose-600 hover:bg-rose-700 text-white font-semibold gap-1.5"
                        >
                            {isDeleting ? (
                                <>
                                    <CgSpinner className="size-4 animate-spin" />
                                    <span>Deleting...</span>
                                </>
                            ) : (
                                <>
                                    <HiOutlineTrash className="size-4" />
                                    <span>Confirm Delete</span>
                                </>
                            )}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default ProductPage;
