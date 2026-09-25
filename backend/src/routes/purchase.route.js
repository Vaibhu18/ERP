import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { purchaseSchema, updatePurchaseSchema } from "../validations/purchase.schema.js";
import {
    addPurchase,
    updatePurchase,
    getPurchases,
    getPurchase,
    deletePurchase,
} from "../controllers/purchase.controller.js";

const router = Router();

router.get("/", authenticate, getPurchases);
router.get("/:purchaseId", authenticate, getPurchase);
router.post("/", authenticate, validateRequestBody(), validateSchema(purchaseSchema), addPurchase);
router.put("/:purchaseId", authenticate, validateRequestBody(), validateSchema(updatePurchaseSchema), updatePurchase);
router.delete("/:purchaseId", authenticate, deletePurchase);

export default router;