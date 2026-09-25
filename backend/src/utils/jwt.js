import jwt from "jsonwebtoken";
import crypto from "crypto";
import ENV from "../config/env.js";

export function createAccessToken(payload) {
    return jwt.sign(payload, ENV.JWT_ACCESS_SECRET, {
        expiresIn: ENV.JWT_ACCESS_EXPIRES_IN,
        algorithm: "HS256",
        issuer: ENV.COMPANY_NAME
    });
}

export function createRefreshToken(payload) {
    return jwt.sign(payload, ENV.JWT_REFRESH_SECRET, {
        expiresIn: ENV.JWT_REFRESH_EXPIRES_IN,
        algorithm: "HS256",
        issuer: ENV.COMPANY_NAME,
        jwtid: crypto.randomUUID()
    });
}

export function verifyAccessToken(token) {
    return jwt.verify(token, ENV.JWT_ACCESS_SECRET);
}

export function verifyRefreshToken(token) {
    return jwt.verify(token, ENV.JWT_REFRESH_SECRET);
}


