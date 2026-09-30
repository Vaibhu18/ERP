import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { cleaningPaymentSchema, cleaningTeamSchema, scrapCleaningEntrySchema } from "../validations/scrapCleaning.schema.js";
import {
    addEntry,
    addPayment,
    changeTeamStatus,
    createTeam,
    deleteEntry,
    deletePayment,
    deleteTeam,
    getLedger,
    getTeams,
    updateEntry,
    updatePayment,
    updateTeam,
} from "../controllers/scrapCleaning.controller.js";

const router = Router();

router.get("/teams", authenticate, getTeams);
router.post("/teams", authenticate, validateRequestBody(), validateSchema(cleaningTeamSchema), createTeam);
router.put("/teams/:teamId", authenticate, validateRequestBody(), validateSchema(cleaningTeamSchema), updateTeam);
router.patch("/teams/:teamId/status", authenticate, changeTeamStatus);
router.delete("/teams/:teamId", authenticate, deleteTeam);

router.get("/ledger", authenticate, getLedger);

router.post("/entries", authenticate, validateRequestBody(), validateSchema(scrapCleaningEntrySchema), addEntry);
router.put("/entries/:entryId", authenticate, validateRequestBody(), validateSchema(scrapCleaningEntrySchema), updateEntry);
router.delete("/entries/:entryId", authenticate, deleteEntry);

router.post("/payments", authenticate, validateRequestBody(), validateSchema(cleaningPaymentSchema), addPayment);
router.put("/payments/:paymentId", authenticate, validateRequestBody(), validateSchema(cleaningPaymentSchema), updatePayment);
router.delete("/payments/:paymentId", authenticate, deletePayment);

export default router;
