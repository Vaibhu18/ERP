import mongoose from "mongoose";
import Product from "../models/product.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import Production from "../models/production.model.js";
import Store from "../models/store.model.js";
import { normalizeToUtcMidnight, parseAndValidateDateRange } from "../utils/date.js";

export const addProduction = async (req, res) => {
    let createdProduction = null;

    try {
        const { productId, date, unit, quantity, weight, shift } = req.body;
        const userId = req.user?._id || req.userId;

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const existingProduct = await Product.findOne({ _id: productId, isActive: true, isDelete: false }).lean();
        if (!existingProduct) {
            return errorResponse(res, 404, "PRODUCT_NOT_FOUND", "Product not found or inactive.");
        }

        if (existingProduct.unit !== unit) {
            return errorResponse(res, 400, "UNIT_MISMATCH", `Product unit mismatch. This product is measured in '${existingProduct.unit}', but '${unit}' was provided.`);
        }

        const parsedQuantity = unit === "QTY" ? Number(quantity) : 0;
        const parsedWeight = unit === "WEIGHT" ? Number(weight) : 0;
        const productionAmount = unit === "QTY" ? parsedQuantity : parsedWeight;

        if (!productionAmount || isNaN(productionAmount) || productionAmount <= 0) {
            return errorResponse(res, 400, "INVALID_PRODUCTION_AMOUNT", `Production ${unit === "QTY" ? "quantity" : "weight"} must be greater than zero.`);
        }

        if (unit === "QTY" && !Number.isInteger(parsedQuantity)) {
            return errorResponse(res, 400, "INVALID_QUANTITY", "Quantity must be a whole number (integer).");
        }

        const duplicateFilter = { productId, date: normalizedDate, shift };
        if (Production.schema.paths.isDelete) {
            duplicateFilter.isDelete = false;
        }

        const existingProduction = await Production.findOne(duplicateFilter).lean();
        if (existingProduction) {
            return errorResponse(res, 409, "PRODUCTION_ALREADY_EXISTS", `Production entry already exists for this product and ${shift} shift on this date.`);
        }

        const productionData = {
            productId,
            date: normalizedDate,
            unit,
            shift,
            quantity: parsedQuantity,
            weight: parsedWeight,
            createdBy: userId,
        };

        createdProduction = await Production.create(productionData);

        let store;
        try {
            store = await Store.findOneAndUpdate(
                { productId },
                {
                    $setOnInsert: { productId, unit: existingProduct.unit },
                    $inc: { availableStock: productionAmount },
                    $set: { updatedBy: userId },
                },
                {
                    upsert: true,
                    returnDocument: "after",
                    runValidators: true,
                }
            );
        } catch (storeError) {
            console.error("Store update failed, rolling back production entry:", storeError?.message);
            try {
                if (createdProduction?._id) {
                    await Production.findByIdAndDelete(createdProduction._id);
                }
            } catch (rollbackError) {
                console.error("CRITICAL: Failed to rollback production entry:", rollbackError?.message);
            }
            throw storeError;
        }

        return successResponse(res, 201, "Production entry added successfully.", { production: createdProduction, store });
    } catch (error) {
        if (error?.code === 11000) {
            return errorResponse(res, 409,
                "PRODUCTION_ALREADY_EXISTS",
                "A production entry for this product and shift already exists on this date."
            );
        }

        console.error("Add Production Entry Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const updateProduction = async (req, res) => {
    try {
        const { id } = req.params;
        const { productId, date, unit, quantity, weight, shift } = req.body;
        const userId = req.user?._id || req.userId;

        if (!userId) {
            return errorResponse(res, 401, "UNAUTHORIZED", "User identity could not be verified.");
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid production ID provided.");
        }

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const productionFilter = { _id: id };
        if (Production.schema.paths.isDelete) {
            productionFilter.isDelete = false;
        }

        const production = await Production.findOne(productionFilter);
        if (!production) {
            return errorResponse(res, 404, "PRODUCTION_NOT_FOUND", "Production entry not found.");
        }

        const oldProductId = production.productId.toString();
        const targetProductId = productId.toString();
        const isProductChanged = oldProductId !== targetProductId;

        const productFilter = { _id: productId, isDelete: false };
        if (isProductChanged) {
            productFilter.isActive = true;
        }

        const product = await Product.findOne(productFilter).lean();
        if (!product) {
            return errorResponse(
                res,
                404,
                "PRODUCT_NOT_FOUND",
                isProductChanged ? "Selected product not found or is inactive." : "Product not found."
            );
        }

        if (product.unit !== unit) {
            return errorResponse(res, 400, "UNIT_MISMATCH", `Product unit mismatch. This product is measured in '${product.unit}', but '${unit}' was provided.`);
        }

        const parsedQuantity = unit === "QTY" ? Number(quantity) : 0;
        const parsedWeight = unit === "WEIGHT" ? Number(weight) : 0;
        const newProductionAmount = unit === "QTY" ? parsedQuantity : parsedWeight;

        if (!newProductionAmount || isNaN(newProductionAmount) || newProductionAmount <= 0) {
            return errorResponse(res, 400, "INVALID_PRODUCTION_AMOUNT", `Production ${unit === "QTY" ? "quantity" : "weight"} must be greater than zero.`);
        }

        if (unit === "QTY" && !Number.isInteger(parsedQuantity)) {
            return errorResponse(res, 400, "INVALID_QUANTITY", "Quantity must be a whole number (integer).");
        }

        const duplicateFilter = { productId, date: normalizedDate, shift, _id: { $ne: id }, };
        if (Production.schema.paths.isDelete) {
            duplicateFilter.isDelete = false;
        }

        const existingDuplicate = await Production.findOne(duplicateFilter).lean();
        if (existingDuplicate) {
            return errorResponse(res, 409, "PRODUCTION_ALREADY_EXISTS", `Another production entry already exists for this product and ${shift} shift on this date.`);
        }

        const oldProductionAmount = production.unit === "QTY" ? production.quantity : production.weight;

        if (isProductChanged) {
            const oldStore = await Store.findOne({ productId: oldProductId });
            if (!oldStore || oldStore.availableStock < oldProductionAmount) {
                return errorResponse(res, 400, "INSUFFICIENT_STOCK", "Cannot reassign product because available stock for previous product is insufficient to deduct.");
            }

            await Store.findOneAndUpdate(
                { productId: oldProductId },
                { $inc: { availableStock: -oldProductionAmount }, $set: { updatedBy: userId } }
            );

            let newStoreUpdated = false;
            try {
                await Store.findOneAndUpdate(
                    { productId: targetProductId },
                    {
                        $setOnInsert: { productId: targetProductId, unit: product.unit },
                        $inc: { availableStock: newProductionAmount },
                        $set: { updatedBy: userId },
                    },
                    {
                        upsert: true,
                        returnDocument: "after",
                        runValidators: true,
                    }
                );
                newStoreUpdated = true;
            } catch (newStoreError) {
                console.error("Failed to update new store, reverting old store deduction:", newStoreError?.message);
                try {
                    await Store.findOneAndUpdate(
                        { productId: oldProductId },
                        { $inc: { availableStock: oldProductionAmount }, $set: { updatedBy: userId } }
                    );
                } catch (rbErr) {
                    console.error("CRITICAL: Failed to rollback old store stock:", rbErr?.message);
                }
                throw newStoreError;
            }

            try {
                production.productId = targetProductId;
                production.date = normalizedDate;
                production.unit = unit;
                production.shift = shift;
                production.quantity = parsedQuantity;
                production.weight = parsedWeight;
                production.createdBy = userId;

                await production.save();
            } catch (prodSaveError) {
                console.error("Failed to save production update, rolling back stores:", prodSaveError?.message);
                try {
                    await Store.findOneAndUpdate(
                        { productId: oldProductId },
                        { $inc: { availableStock: oldProductionAmount }, $set: { updatedBy: userId } }
                    );
                    if (newStoreUpdated) {
                        await Store.findOneAndUpdate(
                            { productId: targetProductId },
                            { $inc: { availableStock: -newProductionAmount }, $set: { updatedBy: userId } }
                        );
                    }
                } catch (rbErr) {
                    console.error("CRITICAL: Failed to rollback stores on production update failure:", rbErr?.message);
                }
                throw prodSaveError;
            }
        } else {
            const delta = newProductionAmount - oldProductionAmount;

            if (delta !== 0) {
                if (delta < 0) {
                    const currentStore = await Store.findOne({ productId: targetProductId });
                    if (!currentStore || currentStore.availableStock + delta < 0) {
                        return errorResponse(res, 400, "INSUFFICIENT_STOCK", "Cannot reduce production amount below currently available stock in store.");
                    }
                }

                await Store.findOneAndUpdate(
                    { productId: targetProductId },
                    {
                        $setOnInsert: { productId: targetProductId, unit: product.unit },
                        $inc: { availableStock: delta },
                        $set: { updatedBy: userId },
                    },
                    {
                        upsert: true,
                        returnDocument: "after",
                        runValidators: true,
                    }
                );

                // Update production document
                try {
                    production.productId = targetProductId;
                    production.date = normalizedDate;
                    production.unit = unit;
                    production.shift = shift;
                    production.quantity = parsedQuantity;
                    production.weight = parsedWeight;
                    production.createdBy = userId;

                    await production.save();
                } catch (prodSaveError) {
                    // Rollback store delta
                    console.error("Failed to save production update, rolling back store stock delta:", prodSaveError?.message);
                    try {
                        await Store.findOneAndUpdate(
                            { productId: targetProductId },
                            { $inc: { availableStock: -delta }, $set: { updatedBy: userId } }
                        );
                    } catch (rbErr) {
                        console.error("CRITICAL: Failed to rollback store delta:", rbErr?.message);
                    }
                    throw prodSaveError;
                }
            } else {
                // Delta is 0, update metadata fields
                production.productId = targetProductId;
                production.date = normalizedDate;
                production.unit = unit;
                production.shift = shift;
                production.quantity = parsedQuantity;
                production.weight = parsedWeight;
                production.createdBy = userId;

                await production.save();
            }
        }

        return successResponse(res, 200, "Production updated successfully.", { production });
    } catch (error) {
        if (error?.code === 11000) {
            return errorResponse(
                res,
                409,
                "PRODUCTION_ALREADY_EXISTS",
                "A production entry for this product and shift already exists on this date."
            );
        }

        console.error("Update Production Entry Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getProductions = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRangeResult = parseAndValidateDateRange(startDate, endDate);

        if (dateRangeResult.error) {
            const { status, code, message } = dateRangeResult.error;
            return errorResponse(res, status, code, message);
        }

        const { start, end } = dateRangeResult;

        const productions = await Production.find({ date: { $gte: start, $lte: end } })
            .populate("productId", "name unit isActive")
            .sort({ date: -1, createdAt: -1 })
            .lean();
        return successResponse(res, 200, "Productions fetched successfully.", { productions });
    } catch (error) {
        console.error("Get Productions Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
}