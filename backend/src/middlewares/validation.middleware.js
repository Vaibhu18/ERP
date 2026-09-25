import { errorResponse } from "../utils/response.js";

export const validateRequestBody = () => (req, res, next) => {
    const METHODS = ["POST", "PUT", "PATCH"];
    if (METHODS.includes(req.method)) {
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
            return errorResponse(res, 400, "INVALID_REQUEST_BODY", "Request body must be a valid JSON object.");
        }
    }

    if (Object.keys(req.body).length === 0) {
        return errorResponse(res, 400, "EMPTY_REQUEST_BODY", "Request body cannot be empty.");
    }

    next();
};

export const validateSchema = (schema) => (req, res, next) => {
    try {
        const result = schema.safeParse(req.body);

        if (!result.success) {
            const errorMessage = result.error?.issues[0]?.message || "Invalid request data.";
            return errorResponse(res, 400, "VALIDATION_ERROR", errorMessage);
        }

        req.body = result.data;

        return next();
    } catch (error) {
        return errorResponse(res, 400, "VALIDATION_ERROR", error.message);
    }
}