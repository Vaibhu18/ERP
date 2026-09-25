import ENV from "../config/env.js";

export function setAuthCookies(res, accessToken, refreshToken) {
    const isProd = ENV.NODE_ENV === "production";

    res.cookie("accessToken", accessToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? "none" : "lax",
        maxAge: 15 * 60 * 1000
    });

    if (refreshToken) {
        res.cookie("refreshToken", refreshToken, {
            httpOnly: true,
            secure: isProd,
            sameSite: isProd ? "none" : "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000
        });
    }
}

export function clearAuthCookies(res) {
    const isProd = ENV.NODE_ENV === "production";
    const options = {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? "none" : "lax",
        maxAge: 0
    };
    res.cookie("accessToken", "", options);
    res.cookie("refreshToken", "", options);
}
