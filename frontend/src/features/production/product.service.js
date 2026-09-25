import apiClient from "@/utils/axios/axiosInstance";

const BASE_URL = "/v1/product";

export const productService = {
    getAllProducts: (params = {}) => apiClient.get(`${BASE_URL}`, { params }),
    getProductById: (id) => apiClient.get(`${BASE_URL}/${id}`),
    registerProduct: (data) => apiClient.post(`${BASE_URL}`, data),
    updateProduct: (id, data) => apiClient.put(`${BASE_URL}/${id}`, data),
    toggleProductStatus: (id) => apiClient.patch(`${BASE_URL}/${id}/status`),
    deleteProduct: (id) => apiClient.delete(`${BASE_URL}/${id}`),
};

export default productService;
