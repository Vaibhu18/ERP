import { Router } from "express";
import { runDailySummary } from "../controllers/cron.controller.js";

const router = Router();

// Called by Vercel Cron; protected by CRON_SECRET, not by a user session
router.get("/daily-summary", runDailySummary);

export default router;
