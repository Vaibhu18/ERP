import { Router } from "express";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { employeeAdvanceSchema, employeeRegisterSchema, updateEmployeeSchema } from "../validations/employee.schema.js";
import {
    changeEmployeeActiveStatus,
    deleteEmployee,
    getAllEmployees,
    getEmployee,
    giveEmployeeAdvance,
    receiveEmployeeAdvance,
    registerEmployee,
    updateEmployee,
} from "../controllers/employee.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", authenticate, getAllEmployees);
router.post("/:id/advance", authenticate, validateRequestBody(), validateSchema(employeeAdvanceSchema), giveEmployeeAdvance);
router.post("/:id/advance/receive", authenticate, validateRequestBody(), validateSchema(employeeAdvanceSchema), receiveEmployeeAdvance);
router.get("/:id", authenticate, getEmployee);
router.post("/", authenticate, validateRequestBody(), validateSchema(employeeRegisterSchema), registerEmployee);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateEmployeeSchema), updateEmployee);
router.patch("/:id/status", authenticate, changeEmployeeActiveStatus);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteEmployee);

export default router;