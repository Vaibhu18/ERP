import { errorResponse, successResponse } from "../utils/response.js";
import Product from "../models/product.model.js";
import Store from "../models/store.model.js";
import mongoose from "mongoose";

export const registerProduct = async (req, res) => {
    try {
        const { name } = req.body;
        const trimmedName = name ? name.trim() : "";

        const existingProduct = await Product.exists({
            name: { $regex: new RegExp(`^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, "i") },
            isDelete: false
        });

        if (existingProduct) {
            return errorResponse(res, 409, "PRODUCT_ALREADY_EXISTS", "A product with this name already exists.");
        }

        const productData = {
            ...req.body,
            name: trimmedName,
            isDelete: false,
            createdBy: req.user._id || req.userId,
        };

        const product = await Product.create(productData);
        return successResponse(res, 201, "Product registered successfully.", { product });
    } catch (error) {
        if (error?.code === 11000) {
            return errorResponse(res, 409, "PRODUCT_ALREADY_EXISTS", "A product with this name already exists.");
        }
        console.error("Product Register Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const updateProduct = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid product ID provided.");
        }

        const existingProduct = await Product.findOne({ _id: id, isDelete: false });
        if (!existingProduct) {
            return errorResponse(res, 404, "PRODUCT_NOT_FOUND", "Product not found.");
        }

        const { name } = req.body;
        const trimmedName = name ? name.trim() : null;

        if (trimmedName) {
            const duplicateProduct = await Product.exists({
                name: { $regex: new RegExp(`^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, "i") },
                _id: { $ne: id },
                isDelete: false
            });
            if (duplicateProduct) {
                return errorResponse(res, 409, "PRODUCT_ALREADY_EXISTS", "Another product with this name already exists.");
            }
        }

        // The unit decides what the stock number means (pieces vs kg), so it can't change under existing stock
        const unitChanged = req.body.unit !== undefined && req.body.unit !== existingProduct.unit;
        if (unitChanged) {
            const store = await Store.findOne({ productId: id });
            if (store && Number(store.availableStock || 0) > 0) {
                return errorResponse(
                    res,
                    409,
                    "UNIT_LOCKED",
                    "The unit can't be changed while this product has stock. Clear the stock first."
                );
            }
        }

        // Sanitize update data to prevent mass-assignment
        const updateData = { ...req.body };
        delete updateData._id;
        delete updateData.isDelete;
        delete updateData.createdBy;
        delete updateData.createdAt;
        delete updateData.updatedAt;

        if (trimmedName) {
            updateData.name = trimmedName;
        }

        const product = await Product.findByIdAndUpdate(
            id,
            { $set: updateData },
            { returnDocument: "after", runValidators: true }
        ).populate("createdBy", "_id name email");

        // Keep the stock record's unit in step with the product (stock is zero here)
        if (unitChanged) {
            await Store.updateOne({ productId: id }, { $set: { unit: product.unit } });
        }

        return successResponse(res, 200, "Product updated successfully.", { product });
    } catch (error) {
        if (error?.code === 11000) {
            return errorResponse(res, 409, "PRODUCT_ALREADY_EXISTS", "Another product with this name already exists.");
        }
        console.error("Update Product Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getAllProducts = async (req, res) => {
    try {
        const hasPaging = req.query.page !== undefined || req.query.limit !== undefined;
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));

        const filter = { isDelete: false };
        const totalCount = await Product.countDocuments(filter);

        let query = Product.find(filter)
            .populate("createdBy", "_id name email")
            .sort({ createdAt: -1 });

        if (hasPaging) {
            const skip = (page - 1) * limit;
            query = query.skip(skip).limit(limit);
        }

        const products = await query.lean();

        const responseData = {
            products,
            totalCount,
        };

        if (hasPaging) {
            responseData.page = page;
            responseData.limit = limit;
            responseData.totalPages = Math.ceil(totalCount / limit) || 1;
        }

        return successResponse(res, 200, "Products fetched successfully.", responseData);
    } catch (error) {
        console.error("Get All Products Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getProduct = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid product ID provided.");
        }

        const product = await Product.findOne({ _id: id, isDelete: false })
            .populate("createdBy", "_id name email")
            .lean();

        if (!product) {
            return errorResponse(res, 404, "PRODUCT_NOT_FOUND", "Product not found.");
        }
        return successResponse(res, 200, "Product fetched successfully.", { product });
    } catch (error) {
        console.error("Get Product Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const changeProductActiveStatus = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid product ID provided.");
        }

        const existingProduct = await Product.findOne({ _id: id, isDelete: false });
        if (!existingProduct) {
            return errorResponse(res, 404, "PRODUCT_NOT_FOUND", "Product not found.");
        }

        const product = await Product.findByIdAndUpdate(
            id,
            { $set: { isActive: !existingProduct.isActive } },
            { returnDocument: 'after' }
        ).populate("createdBy", "_id name email");

        return successResponse(res, 200, "Product status changed successfully.", { product });
    } catch (error) {
        console.error("Change Product Active Status Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const deleteProduct = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid product ID provided.");
        }

        const existingProduct = await Product.findOne({ _id: id, isDelete: false });
        if (!existingProduct) {
            return errorResponse(res, 404, "PRODUCT_NOT_FOUND", "Product not found or already deleted.");
        }

        // DEF-015: Referential integrity - block deletion if Store has available stock > 0
        const activeStock = await Store.findOne({ productId: id, availableStock: { $gt: 0 } });
        if (activeStock) {
            return errorResponse(
                res,
                400,
                "PRECONDITION_FAILED",
                "Cannot delete product with active inventory stock in warehouse."
            );
        }

        const product = await Product.findByIdAndUpdate(
            id,
            { $set: { isDelete: true, isActive: false } },
            { returnDocument: 'after' }
        ).populate("createdBy", "_id name email");

        return successResponse(res, 200, "Product deleted successfully.", { product });
    } catch (error) {
        console.error("Product Delete Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};