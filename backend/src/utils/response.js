// Send standard success response
export const successResponse = (
    res,
    statusCode = 200,
    message = "Success",
    data = null,
) => {
    return res.status(statusCode).json({
        success: true,
        message,
        data,
    });
};

// Send standard error response
export const errorResponse = (
    res,
    statusCode = 500,
    errorType = "INTERNAL_SERVER_ERROR",
    message = "Something went wrong",
) => {
    return res.status(statusCode).json({
        success: false,
        errorType,
        message,
    });
};
