import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { sellSchema, updateSellSchema } from "../validations/sell.schema.js";
import { addSell, updateSell, getSells, getSell, deleteSell, } from "../controllers/sell.controller.js";

const router = Router();

router.get("/", authenticate, getSells);
router.get("/:sellId", authenticate, getSell);
router.post("/", authenticate, validateRequestBody(), validateSchema(sellSchema), addSell);
router.put("/:sellId", authenticate, validateRequestBody(), validateSchema(updateSellSchema), updateSell);
router.delete("/:sellId", authenticate, deleteSell);

export default router;