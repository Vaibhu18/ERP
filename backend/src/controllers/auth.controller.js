import User from "../models/user.model.js";
import { clearAuthCookies, setAuthCookies } from "../utils/cookie.js";
import { createAccessToken, createRefreshToken, verifyRefreshToken } from "../utils/jwt.js";
import { successResponse, errorResponse } from "../utils/response.js";
import ENV from "../config/env.js";

export async function registerUser(req, res) {
    try {
        const { name, email, password } = req.body;

        const existingUser = await User.exists({ email });

        if (existingUser) {
            return errorResponse(res, 409, "USER_ALREADY_EXISTS", "An account with this email address already exists.",);
        }

        const user = await User.create({ name, email, password });

        const accessToken = createAccessToken({ id: user._id.toString(), role: user.role });
        const refreshToken = createRefreshToken({ id: user._id.toString() });

        user.refreshToken = refreshToken;
        await user.save();

        setAuthCookies(res, accessToken, refreshToken);

        return successResponse(res, 201, "User registered successfully.", {
            user: {
                id: user._id.toString(),
                name: user.name,
                email: user.email,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        });
    } catch (error) {
        console.error("User Register Controller : ", error && error?.message || "Something went wrong")
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong",);
    }
}


export async function loginUser(req, res) {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email }).select("+password");

        if (!user) {
            return errorResponse(res, 400, "INVALID_CREDENTIALS", "Invalid email or password.");
        }

        if (user.isActive === false) {
            return errorResponse(res, 403, "ACCOUNT_DEACTIVATED", "Your account has been deactivated.");
        }

        const isPasswordMatch = await user.comparePassword(password);

        if (!isPasswordMatch) {
            return errorResponse(res, 400, "INVALID_CREDENTIALS", "Invalid email or password.");
        }

        const accessToken = createAccessToken({ id: user._id.toString(), role: user.role });
        const refreshToken = createRefreshToken({ id: user._id.toString() });

        user.refreshToken = refreshToken;
        await user.save();

        setAuthCookies(res, accessToken, refreshToken);

        return successResponse(res, 200, "User logged in successfully.", {
            user: {
                id: user._id.toString(),
                name: user.name,
                email: user.email,
                role: user.role,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        });
    } catch (error) {
        console.error("User Login Controller : ", error && error?.message || "Something went wrong");
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong");
    }
}


export async function refreshAccessToken(req, res) {
    try {
        const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

        if (!incomingRefreshToken) {
            return errorResponse(res, 401, "REFRESH_TOKEN_REQUIRED", "Refresh token is missing.");
        }

        let payload;
        try {
            payload = verifyRefreshToken(incomingRefreshToken);
        } catch (error) {
            return errorResponse(res, 403, "INVALID_REFRESH_TOKEN", "Refresh token expired or invalid.");
        }

        const user = await User.findById(payload.id).select("+refreshToken");
        if (!user || user.refreshToken !== incomingRefreshToken) {
            return errorResponse(res, 403, "INVALID_REFRESH_TOKEN", "Invalid refresh token.");
        }

        if (user.isActive === false) {
            return errorResponse(res, 403, "ACCOUNT_DEACTIVATED", "Your account has been deactivated.");
        }

        const newAccessToken = createAccessToken({ id: user._id.toString(), role: user.role });
        const newRefreshToken = createRefreshToken({ id: user._id.toString() });

        user.refreshToken = newRefreshToken;
        await user.save();

        setAuthCookies(res, newAccessToken, newRefreshToken);

        return successResponse(res, 200, "Token refreshed successfully.", {
            accessToken: newAccessToken,
            refreshToken: newRefreshToken,
        });
    } catch (error) {
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
}



export async function logoutUser(req, res) {
    try {
        const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

        if (req.user?._id) {
            await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });
        } else if (incomingRefreshToken) {
            await User.findOneAndUpdate({ refreshToken: incomingRefreshToken }, { $unset: { refreshToken: 1 } });
        }

        clearAuthCookies(res);
        return successResponse(res, 200, "Logged out successfully.");
    } catch (error) {
        clearAuthCookies(res);
        return successResponse(res, 200, "Logged out successfully.");
    }
}


export const getTrustedClientUrl = (requestedUrl) => {
    const defaultClient = (ENV.NODE_ENV === "production" ? ENV.CLIENT_URL_PROD : ENV.CLIENT_URL_DEV).replace(/\/$/, "");
    if (!requestedUrl) return defaultClient;
    try {
        const parsedRequested = new URL(requestedUrl);
        const allowedHosts = [
            new URL(ENV.CLIENT_URL_DEV).host,
            new URL(ENV.CLIENT_URL_PROD).host,
            "localhost",
            "127.0.0.1",
        ];
        if (allowedHosts.includes(parsedRequested.host)) {
            return `${parsedRequested.protocol}//${parsedRequested.host}`;
        }
    } catch (e) { }
    return defaultClient;
};

export async function googleCallback(req, res) {
    let clientUrl = (ENV.NODE_ENV === "production" ? ENV.CLIENT_URL_PROD : ENV.CLIENT_URL_DEV).replace(/\/$/, "");

    if (req.query.state) {
        try {
            const parsed = JSON.parse(Buffer.from(req.query.state, "base64").toString());
            if (parsed.redirectOrigin) {
                clientUrl = getTrustedClientUrl(parsed.redirectOrigin);
            }
        } catch (e) { }
    }

    try {
        const user = req.user;

        if (!user) {
            return res.redirect(`${clientUrl}/login?error=Google authentication failed`);
        }

        const accessToken = createAccessToken({ id: user._id.toString(), role: user.role });
        const refreshToken = createRefreshToken({ id: user._id.toString() });

        await User.updateOne({ _id: user._id }, { $set: { refreshToken } });

        setAuthCookies(res, accessToken, refreshToken);

        return res.redirect(`${clientUrl}/dashboard`);
    } catch (error) {
        console.error("Google Callback Controller : ", error && error?.message || "Something went wrong");
        return res.redirect(`${clientUrl}/login?error=Something went wrong during Google sign in`);
    }
}

export async function getAuthUser(req, res) {
    try {
        const { password, refreshToken, ...sanitizedUser } = req.user || {};
        return successResponse(res, 200, "User authentication successfull.", {
            user: sanitizedUser
        });
    } catch (error) {
        console.error("Auth User Controller : ", error && error?.message || "Something went wrong");
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong");
    }
}