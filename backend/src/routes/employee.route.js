import { Router } from "express";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { employeeRegisterSchema, updateEmployeeSchema } from "../validations/employee.schema.js";
import { changeEmployeeActiveStatus, deleteEmployee, getAllEmployees, getEmployee, registerEmployee, updateEmployee } from "../controllers/employee.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", authenticate, getAllEmployees);
router.get("/:id", authenticate, getEmployee);
router.post("/", authenticate, validateRequestBody(), validateSchema(employeeRegisterSchema), registerEmployee);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateEmployeeSchema), updateEmployee);
router.patch("/:id/status", authenticate, changeEmployeeActiveStatus);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteEmployee);

export default router;