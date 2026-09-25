import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { paymentSchema, updatePaymentSchema } from "../validations/payment.schema.js";
import {
    getPendingSalaryEmployees,
    getPaidSalaryEmployees,
    getPayments,
    getPayment,
    addPayment,
    updatePayment,
    deletePayment,
} from "../controllers/payment.controller.js";

const router = Router();

router.get("/pending", authenticate, getPendingSalaryEmployees);
router.get("/paid", authenticate, getPaidSalaryEmployees);
router.get("/", authenticate, getPayments);
router.get("/:paymentId", authenticate, getPayment);
router.post("/", authenticate, validateRequestBody(), validateSchema(paymentSchema), addPayment);
router.put("/:paymentId", authenticate, validateRequestBody(), validateSchema(updatePaymentSchema), updatePayment);
router.delete("/:paymentId", authenticate, deletePayment);

export default router;