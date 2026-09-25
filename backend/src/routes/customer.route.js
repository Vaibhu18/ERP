import { Router } from "express";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import { changeCustomerActiveStatus, deleteCustomer, getAllCustomers, getCustomer, registerCustomer, updateCustomer } from "../controllers/customer.controller.js";
import { customerRegisterSchema, updateCustomerSchema } from "../validations/customer.schema.js";

const router = Router();

router.get("/", authenticate, getAllCustomers);
router.get("/:id", authenticate, getCustomer);
router.post("/", authenticate, validateRequestBody(), validateSchema(customerRegisterSchema), registerCustomer);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateCustomerSchema), updateCustomer);
router.patch("/:id/status", authenticate, changeCustomerActiveStatus);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteCustomer);

export default router;