import Store from "../models/store.model.js";
import { errorResponse, successResponse } from "../utils/response.js";

/**
 * Get available stock product-wise with populated product and user details.
 */
export const getAvailableStock = async (req, res) => {
    try {
        const stocks = await Store.find()
            .populate({
                path: "productId",
                match: { isDelete: false },
                select: "_id name unit isActive",
            })
            .populate("updatedBy", "_id name email")
            .sort({ updatedAt: -1 })
            .lean();

        // Filter out records where the referenced product is deleted
        const validStocks = stocks.filter((s) => s.productId);

        return successResponse(res, 200, "Store stock fetched successfully.", {
            stocks: validStocks,
        });
    } catch (error) {
        console.error("Get Store Stock Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};
