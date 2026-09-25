import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validateRequestBody, validateSchema } from "../middlewares/validation.middleware.js";
import { transactionSchema, updateTransactionSchema } from "../validations/transaction.schema.js";
import { addTransaction, updateTransaction, getTransactions, getTransaction, deleteTransaction } from "../controllers/transaction.controller.js";

const router = Router();

router.get("/", authenticate, getTransactions);
router.get("/:transactionId", authenticate, getTransaction);
router.post("/", authenticate, validateRequestBody(), validateSchema(transactionSchema), addTransaction);
router.put("/:transactionId", authenticate, validateRequestBody(), validateSchema(updateTransactionSchema), updateTransaction);
router.delete("/:transactionId", authenticate, deleteTransaction);

export default router;