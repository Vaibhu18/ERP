import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { getAccount } from "../controllers/account.controller.js";

const router = Router();

router.get("/", authenticate, getAccount);

export default router;
