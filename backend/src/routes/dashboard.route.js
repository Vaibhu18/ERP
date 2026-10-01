import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
    dashboardActivity,
    dashboardAgeing,
    dashboardAlerts,
    dashboardInventory,
    dashboardSummary,
    dashboardTrends,
} from "../controllers/dashboard.controller.js";

const router = Router();

// Read-only aggregates. Money widgets are gated by `scope.canViewFinancials` in the summary response;
// restricting them to ADMIN later means adding authorize("ADMIN") here.
router.get("/summary", authenticate, dashboardSummary);
router.get("/trends", authenticate, dashboardTrends);
router.get("/ageing", authenticate, dashboardAgeing);
router.get("/inventory", authenticate, dashboardInventory);
router.get("/alerts", authenticate, dashboardAlerts);
router.get("/activity", authenticate, dashboardActivity);

export default router;
