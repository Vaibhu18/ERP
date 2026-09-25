import { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { productService } from "./product.service";
import { productionService } from "./production.service";
import { getLast30DaysRange } from "@/utils/dateUtils";

const ProductionContext = createContext(null);

export const ProductionProvider = ({ children }) => {
    // ================= Product State =================
    const [products, setProducts] = useState([]);
    const [totalProducts, setTotalProducts] = useState(0);
    const [isProductsLoading, setIsProductsLoading] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);

    // ================= Production State =================
    const [productions, setProductions] = useState([]);
    const [isProductionsLoading, setIsProductionsLoading] = useState(false);
    const [editingProduction, setEditingProduction] = useState(null);

    // ================= Stock / Store State =================
    const [stocks, setStocks] = useState([]);
    const [isStocksLoading, setIsStocksLoading] = useState(false);

    // Fetch Products
    const getProductList = useCallback(async (params = {}) => {
        setIsProductsLoading(true);
        try {
            const response = await productService.getAllProducts(params);
            const productData = response?.data?.data?.products || response?.data?.data || [];
            const count = response?.data?.data?.totalCount ?? productData.length;

            setProducts(Array.isArray(productData) ? productData : []);
            setTotalProducts(count);
            return productData;
        } catch (error) {
            console.error("Get product list failed:", error);
            throw error;
        } finally {
            setIsProductsLoading(false);
        }
    }, []);

    // Fetch Productions
    const getProductionList = useCallback(async (params = {}) => {
        setIsProductionsLoading(true);
        try {
            const defaultRange = getLast30DaysRange();
            const queryParams = {
                startDate: params.startDate || defaultRange.startDate,
                endDate: params.endDate || defaultRange.endDate,
                ...params,
            };

            const response = await productionService.getProductions(queryParams);
            const productionData = response?.data?.data?.productions || response?.data?.data || [];

            setProductions(Array.isArray(productionData) ? productionData : []);
            return productionData;
        } catch (error) {
            console.error("Get production list failed:", error);
            throw error;
        } finally {
            setIsProductionsLoading(false);
        }
    }, []);

    // Fetch Stocks
    const getStockList = useCallback(async () => {
        setIsStocksLoading(true);
        try {
            const response = await productionService.getAvailableStock();
            const stockData = response?.data?.data?.stocks || response?.data?.data || [];

            setStocks(Array.isArray(stockData) ? stockData : []);
            return stockData;
        } catch (error) {
            console.error("Get stock list failed:", error);
            throw error;
        } finally {
            setIsStocksLoading(false);
        }
    }, []);

    // Initial load: products on mount
    useEffect(() => {
        let isMounted = true;
        const loadInitial = async () => {
            try {
                const response = await productService.getAllProducts();
                if (isMounted) {
                    const productData = response?.data?.data?.products || response?.data?.data || [];
                    const count = response?.data?.data?.totalCount ?? productData.length;
                    setProducts(Array.isArray(productData) ? productData : []);
                    setTotalProducts(count);
                }
            } catch (err) {
                console.error("Initial product load failed:", err);
            }
        };

        loadInitial();
        return () => {
            isMounted = false;
        };
    }, []);

    // Product mutations
    const addProduct = useCallback(async (data) => {
        try {
            const response = await productService.registerProduct(data);
            const newProduct = response?.data?.data?.product || response?.data?.data;
            if (newProduct) {
                setProducts((prev) => [newProduct, ...prev]);
                setTotalProducts((prev) => prev + 1);
            }
            return newProduct;
        } catch (error) {
            console.error("Add product failed:", error);
            throw error;
        }
    }, []);

    const updateProduct = useCallback(async (id, data) => {
        try {
            const response = await productService.updateProduct(id, data);
            const updated = response?.data?.data?.product || response?.data?.data;
            if (updated) {
                setProducts((prev) => prev.map((p) => ((p._id || p.id) === id ? updated : p)));
            }
            return updated;
        } catch (error) {
            console.error("Update product failed:", error);
            throw error;
        }
    }, []);

    const toggleProductStatus = useCallback(async (id) => {
        try {
            const response = await productService.toggleProductStatus(id);
            const updated = response?.data?.data?.product || response?.data?.data;
            if (updated) {
                setProducts((prev) => prev.map((p) => ((p._id || p.id) === id ? updated : p)));
            }
            return updated;
        } catch (error) {
            console.error("Toggle product status failed:", error);
            throw error;
        }
    }, []);

    const deleteProduct = useCallback(async (id) => {
        try {
            await productService.deleteProduct(id);
            setProducts((prev) => prev.filter((p) => (p._id || p.id) !== id));
            setTotalProducts((prev) => Math.max(0, prev - 1));
            return true;
        } catch (error) {
            console.error("Delete product failed:", error);
            throw error;
        }
    }, []);

    // Production mutations
    const addProduction = useCallback(async (data) => {
        try {
            const response = await productionService.addProduction(data);
            const newProd = response?.data?.data?.production || response?.data?.data;
            if (newProd) {
                setProductions((prev) => [newProd, ...prev]);
            }
            return newProd;
        } catch (error) {
            console.error("Add production failed:", error);
            throw error;
        }
    }, []);

    const updateProduction = useCallback(async (id, data) => {
        try {
            const response = await productionService.updateProduction(id, data);
            const updated = response?.data?.data?.production || response?.data?.data;
            if (updated) {
                setProductions((prev) => prev.map((prod) => ((prod._id || prod.id) === id ? updated : prod)));
            }
            return updated;
        } catch (error) {
            console.error("Update production failed:", error);
            throw error;
        }
    }, []);

    const value = useMemo(
        () => ({
            // Products
            products,
            totalProducts,
            isProductsLoading,
            getProductList,
            addProduct,
            updateProduct,
            toggleProductStatus,
            deleteProduct,
            editingProduct,
            setEditingProduct,

            // Productions
            productions,
            isProductionsLoading,
            getProductionList,
            addProduction,
            updateProduction,
            editingProduction,
            setEditingProduction,

            // Stocks
            stocks,
            isStocksLoading,
            getStockList,
        }),
        [
            products,
            totalProducts,
            isProductsLoading,
            getProductList,
            addProduct,
            updateProduct,
            toggleProductStatus,
            deleteProduct,
            editingProduct,
            setEditingProduct,
            productions,
            isProductionsLoading,
            getProductionList,
            addProduction,
            updateProduction,
            editingProduction,
            setEditingProduction,
            stocks,
            isStocksLoading,
            getStockList,
        ]
    );

    return <ProductionContext.Provider value={value}>{children}</ProductionContext.Provider>;
};

export const useProduction = () => {
    const context = useContext(ProductionContext);
    if (!context) {
        throw new Error("useProduction must be used within a ProductionProvider");
    }
    return context;
};

export default ProductionContext;
