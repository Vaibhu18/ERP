import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { expenseSchema } from "../validations/expense.schema.js";
import { addExpense, deleteExpense, getExpense, getExpenses, updateExpense } from "../controllers/expense.controller.js";

const router = Router();

router.get("/", authenticate, getExpenses);
router.get("/:expenseId", authenticate, getExpense);
router.post("/", authenticate, validateRequestBody(), validateSchema(expenseSchema), addExpense);
router.put("/:expenseId", authenticate, validateRequestBody(), validateSchema(expenseSchema), updateExpense);
router.delete("/:expenseId", authenticate, deleteExpense);

export default router;
