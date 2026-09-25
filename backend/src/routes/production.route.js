import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { productionSchema, updateProductionSchema } from "../validations/production.schema.js";
import { addProduction, updateProduction, getProductions } from "../controllers/production.controller.js";


const router = Router();

router.get("/", authenticate, getProductions);
router.post("/", authenticate, validateRequestBody(), validateSchema(productionSchema), addProduction);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateProductionSchema), updateProduction);

export default router;