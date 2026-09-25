import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { attendanceSchema, updateAttendanceSchema } from "../validations/attendance.schema.js";
import { getAllEmployeesAttendance, getEmployeeAttendanceById, markAttendance, updateAttendance, } from "../controllers/attendance.controller.js";

const router = Router();

router.get("/", authenticate, getAllEmployeesAttendance);
router.get("/:id", authenticate, getEmployeeAttendanceById);
router.post("/", authenticate, validateRequestBody(), validateSchema(attendanceSchema), markAttendance);
router.put("/:id", authenticate, validateRequestBody(), validateSchema(updateAttendanceSchema), updateAttendance);

export default router;