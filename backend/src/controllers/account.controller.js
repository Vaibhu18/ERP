import Account from "../models/account.model.js";
import { successResponse, errorResponse } from "../utils/response.js";

export const getAccount = async (req, res) => {
    try {
        let account = await Account.findOne().lean();
        if (!account) {
            account = { balance: 0, receivableAmount: 0, payableAmount: 0 };
        }
        return successResponse(res, 200, "Account fetched successfully.", { account });
    } catch (error) {
        console.error("Get Account Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};
