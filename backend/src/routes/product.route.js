import { Router } from "express";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import { productRegisterSchema, updateProductSchema } from "../validations/product.schema.js";
import { changeProductActiveStatus, deleteProduct, getAllProducts, getProduct, registerProduct, updateProduct } from "../controllers/product.controller.js";

const router = Router();

router.get("/", authenticate, getAllProducts);
router.get("/:id", authenticate, getProduct);
router.post("/", authenticate, validateRequestBody(), validateSchema(productRegisterSchema), registerProduct);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateProductSchema), updateProduct);
router.patch("/:id/status", authenticate, changeProductActiveStatus);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteProduct);

export default router;