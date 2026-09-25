import { Router } from "express";
import passport from "passport";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { getAuthUser, getTrustedClientUrl, googleCallback, loginUser, logoutUser, refreshAccessToken, registerUser } from "../controllers/auth.controller.js";
import { authenticate, optionalAuthenticate } from "../middlewares/auth.middleware.js";
import ENV from "../config/env.js";
import { loginSchema, registerSchema } from "../validations/auth.schema.js";

const router = Router();

router.post("/register", validateRequestBody(), validateSchema(registerSchema), registerUser);
router.post("/login", validateRequestBody(), validateSchema(loginSchema), loginUser);
router.post("/logout", optionalAuthenticate, logoutUser);
router.post("/refresh-token", refreshAccessToken);
router.get("/me", authenticate, getAuthUser);

router.get("/google", (req, res, next) => {
    const rawOrigin = req.query.redirect_to || req.headers.referer || "";
    const redirectOrigin = getTrustedClientUrl(rawOrigin);
    const state = Buffer.from(JSON.stringify({ redirectOrigin })).toString("base64");

    passport.authenticate("google", {
        scope: ["profile", "email"],
        state,
    })(req, res, next);
});

router.get("/google/callback", (req, res, next) => {
    let clientUrl = (ENV.NODE_ENV === "production" ? ENV.CLIENT_URL_PROD : ENV.CLIENT_URL_DEV).replace(/\/$/, "");
    if (req.query.state) {
        try {
            const parsed = JSON.parse(Buffer.from(req.query.state, "base64").toString());
            if (parsed.redirectOrigin) {
                clientUrl = getTrustedClientUrl(parsed.redirectOrigin);
            }
        } catch (e) { }
    }

    passport.authenticate("google", {
        session: false,
        failureRedirect: `${clientUrl}/login?error=Google authentication failed`,
    })(req, res, next);
}, googleCallback);

export default router;