import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { getAvailableStock } from "../controllers/store.controller.js";

const router = Router();

router.get("/", authenticate, getAvailableStock);

export default router;
