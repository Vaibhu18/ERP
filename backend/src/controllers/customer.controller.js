import mongoose from "mongoose";
import Customer from "../models/customer.model.js";
import Account from "../models/account.model.js";
import { partyHasLedger } from "../services/ledger.service.js";
import { nextDocumentNumber } from "../services/documentNumber.service.js";
import { errorResponse, successResponse } from "../utils/response.js";

export const registerCustomer = async (req, res) => {
    let account = null;
    let rec = 0;
    let pay = 0;

    try {
        const { contact, gstin, receivableAmount, payableAmount } = req.body;
        const gstinUpper = gstin ? gstin.trim().toUpperCase() : null;

        rec = Number(receivableAmount || 0);
        pay = Number(payableAmount || 0);

        // Mutually exclusive: cannot have both receivable and payable > 0
        if (rec > 0 && pay > 0) {
            return errorResponse(
                res,
                400,
                "INVALID_AMOUNTS",
                "Customer cannot have both receivable and payable amounts simultaneously. Choose only one."
            );
        }

        const [existingContact, existingGstin] = await Promise.all([
            contact ? Customer.exists({ contact, isDelete: false }) : null,
            gstinUpper ? Customer.findOne({ gstin: gstinUpper, isDelete: false }) : null,
        ]);

        if (existingContact) {
            return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "A customer with this contact number already exists.");
        }

        if (existingGstin) {
            return errorResponse(res, 409, "GSTIN_ALREADY_EXISTS", "A customer with this GSTIN already exists.");
        }

        const userId = req.user?._id || req.userId;

        // Update Account balances if opening dues exist
        if (rec > 0 || pay > 0) {
            account = await Account.findOne();
            if (!account) {
                account = await Account.create({
                    receivableAmount: rec,
                    payableAmount: pay,
                    balance: 0,
                    updatedBy: userId,
                });
            } else {
                account.receivableAmount += rec;
                account.payableAmount += pay;
                account.updatedBy = userId;
                await account.save();
            }
        }

        const customerData = {
            ...req.body,
            receivableAmount: rec,
            payableAmount: pay,
            isDelete: false,
            createdBy: userId,
        };

        if (gstinUpper) {
            customerData.gstin = gstinUpper;
        }

        let customer;
        try {
            customerData.customerCode = await nextDocumentNumber("CUSTOMER");
            customer = await Customer.create(customerData);
        } catch (createError) {
            // Revert account adjustment on creation failure
            if (account && (rec > 0 || pay > 0)) {
                account.receivableAmount -= rec;
                account.payableAmount -= pay;
                account.updatedBy = userId;
                await account.save();
            }
            if (createError?.code === 11000) {
                const field = Object.keys(createError.keyPattern || {})[0];
                if (field === "contact") {
                    return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "A customer with this contact number already exists.");
                }
                if (field === "gstin") {
                    return errorResponse(res, 409, "GSTIN_ALREADY_EXISTS", "A customer with this GSTIN already exists.");
                }
                return errorResponse(res, 409, "CUSTOMER_ALREADY_EXISTS", "A customer with this information already exists.");
            }
            console.error("Customer Create Controller Error: ", createError?.message || createError);
            return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Failed to create customer.");
        }

        return successResponse(res, 201, "Customer registered successfully.", { customer });
    } catch (error) {
        // Revert account adjustment if unhandled error occurs
        if (account && (rec > 0 || pay > 0)) {
            try {
                account.receivableAmount -= rec;
                account.payableAmount -= pay;
                account.updatedBy = req.user?._id || req.userId;
                await account.save();
            } catch (revertErr) {
                console.error("Account Revert Error on Register: ", revertErr);
            }
        }
        if (error?.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0];
            if (field === "contact") {
                return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "A customer with this contact number already exists.");
            }
            if (field === "gstin") {
                return errorResponse(res, 409, "GSTIN_ALREADY_EXISTS", "A customer with this GSTIN already exists.");
            }
            return errorResponse(res, 409, "CUSTOMER_ALREADY_EXISTS", "A customer with this information already exists.");
        }
        console.error("Customer Register Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const updateCustomer = async (req, res) => {
    let account = null;
    let oldReceivableAmount = 0;
    let oldPayableAmount = 0;
    let newReceivableAmount = 0;
    let newPayableAmount = 0;
    let accountModified = false;

    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid customer ID provided.");
        }

        const existingCustomer = await Customer.findOne({ _id: id, isDelete: false });
        if (!existingCustomer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found.");
        }

        // DEF-011: IDOR check - only creator or ADMIN can update
        const requestingUserId = req.user?._id?.toString() || req.userId?.toString();
        const isOwner = existingCustomer.createdBy && requestingUserId && existingCustomer.createdBy.toString() === requestingUserId;
        const isAdmin = req.user?.role === "ADMIN";

        if (!isOwner && !isAdmin && existingCustomer.createdBy) {
            return errorResponse(res, 403, "FORBIDDEN", "You do not have permission to update this customer.");
        }

        const { contact, gstin } = req.body;
        const gstinUpper = gstin ? gstin.trim().toUpperCase() : null;

        oldReceivableAmount = Number(existingCustomer.receivableAmount || 0);
        oldPayableAmount = Number(existingCustomer.payableAmount || 0);

        newReceivableAmount = req.body.receivableAmount !== undefined
            ? Number(req.body.receivableAmount || 0)
            : oldReceivableAmount;

        newPayableAmount = req.body.payableAmount !== undefined
            ? Number(req.body.payableAmount || 0)
            : oldPayableAmount;

        // Mutually exclusive: cannot have both receivable and payable > 0
        // Once bills or payments exist the balance is driven by the party ledger; opening dues are frozen
        const balanceChanged = newReceivableAmount !== oldReceivableAmount || newPayableAmount !== oldPayableAmount;
        if (balanceChanged && (await partyHasLedger(existingCustomer._id))) {
            return errorResponse(
                res,
                409,
                "OPENING_BALANCE_LOCKED",
                "Opening dues can't be changed after bills or payments are recorded for this party. Record a receipt or payment to adjust the balance."
            );
        }

        if (newReceivableAmount > 0 && newPayableAmount > 0) {
            return errorResponse(
                res,
                400,
                "INVALID_AMOUNTS",
                "Customer cannot have both receivable and payable amounts simultaneously. Choose only one."
            );
        }

        if (contact || gstinUpper) {
            const [duplicateContact, duplicateGstin] = await Promise.all([
                contact ? Customer.findOne({ contact, _id: { $ne: id }, isDelete: false }) : null,
                gstinUpper ? Customer.findOne({ gstin: gstinUpper, _id: { $ne: id }, isDelete: false }) : null,
            ]);

            if (duplicateContact) {
                return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "Another customer with this contact number already exists.");
            }

            if (duplicateGstin) {
                return errorResponse(res, 409, "GSTIN_ALREADY_EXISTS", "Another customer with this GSTIN already exists.");
            }
        }

        const userId = req.user?._id || req.userId;

        // Adjust Account balances:
        // account.receivableAmount -= oldReceivableAmount;
        // account.payableAmount -= oldPayableAmount;
        // account.receivableAmount += newReceivableAmount;
        // account.payableAmount += newPayableAmount;
        const recDiff = newReceivableAmount - oldReceivableAmount;
        const payDiff = newPayableAmount - oldPayableAmount;

        if (recDiff !== 0 || payDiff !== 0) {
            account = await Account.findOne();
            if (!account) {
                account = await Account.create({
                    receivableAmount: newReceivableAmount,
                    payableAmount: newPayableAmount,
                    balance: 0,
                    updatedBy: userId,
                });
                accountModified = true;
            } else {
                account.receivableAmount = account.receivableAmount - oldReceivableAmount + newReceivableAmount;
                account.payableAmount = account.payableAmount - oldPayableAmount + newPayableAmount;
                account.updatedBy = userId;
                await account.save();
                accountModified = true;
            }
        }

        // Sanitize update data to prevent mass-assignment
        const updateData = { ...req.body };
        delete updateData._id;
        delete updateData.customerCode;
        delete updateData.isDelete;
        delete updateData.createdBy;
        delete updateData.createdAt;
        delete updateData.updatedAt;

        if (req.body.receivableAmount !== undefined) {
            updateData.receivableAmount = newReceivableAmount;
        }
        if (req.body.payableAmount !== undefined) {
            updateData.payableAmount = newPayableAmount;
        }

        if (gstinUpper) {
            updateData.gstin = gstinUpper;
        }

        let customer;
        try {
            customer = await Customer.findByIdAndUpdate(
                id,
                { $set: updateData },
                { returnDocument: 'after', runValidators: true }
            ).populate("createdBy", "_id name email");
        } catch (updateErr) {
            // Revert account adjustment on failure
            if (account && accountModified) {
                account.receivableAmount = account.receivableAmount - newReceivableAmount + oldReceivableAmount;
                account.payableAmount = account.payableAmount - newPayableAmount + oldPayableAmount;
                account.updatedBy = userId;
                await account.save();
            }
            if (updateErr?.code === 11000) {
                const field = Object.keys(updateErr.keyPattern || {})[0];
                if (field === "contact") {
                    return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "Another customer with this contact number already exists.");
                }
                if (field === "gstin") {
                    return errorResponse(res, 409, "GSTIN_ALREADY_EXISTS", "Another customer with this GSTIN already exists.");
                }
                return errorResponse(res, 409, "CUSTOMER_ALREADY_EXISTS", "Another customer with this information already exists.");
            }
            console.error("Update Customer findByIdAndUpdate Error: ", updateErr?.message || updateErr);
            return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Failed to update customer.");
        }

        return successResponse(res, 200, "Customer updated successfully.", { customer });
    } catch (error) {
        // Revert account adjustment on unhandled error
        if (account && accountModified) {
            try {
                account.receivableAmount = account.receivableAmount - newReceivableAmount + oldReceivableAmount;
                account.payableAmount = account.payableAmount - newPayableAmount + oldPayableAmount;
                account.updatedBy = req.user?._id || req.userId;
                await account.save();
            } catch (revertErr) {
                console.error("Account Revert Error on Update: ", revertErr);
            }
        }
        if (error?.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0];
            if (field === "contact") {
                return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "Another customer with this contact number already exists.");
            }
            if (field === "gstin") {
                return errorResponse(res, 409, "GSTIN_ALREADY_EXISTS", "Another customer with this GSTIN already exists.");
            }
            return errorResponse(res, 409, "CUSTOMER_ALREADY_EXISTS", "Another customer with this information already exists.");
        }
        console.error("Update Customer Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getAllCustomers = async (req, res) => {
    try {
        const hasPaging = req.query.page !== undefined || req.query.limit !== undefined;
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));

        const filter = { isDelete: false };
        const totalCount = await Customer.countDocuments(filter);

        let query = Customer.find(filter)
            .populate("createdBy", "_id name email")
            .sort({ createdAt: -1 });

        if (hasPaging) {
            const skip = (page - 1) * limit;
            query = query.skip(skip).limit(limit);
        }

        const customers = await query.lean();

        const responseData = {
            customers,
            totalCount,
        };

        if (hasPaging) {
            responseData.page = page;
            responseData.limit = limit;
            responseData.totalPages = Math.ceil(totalCount / limit) || 1;
        }

        return successResponse(res, 200, "Customers fetched successfully.", responseData);
    } catch (error) {
        console.error("Get All Customers Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getCustomer = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid customer ID provided.");
        }

        const customer = await Customer.findOne({ _id: id, isDelete: false })
            .populate("createdBy", "_id name email")
            .lean();

        if (!customer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found.");
        }
        return successResponse(res, 200, "Customer fetched successfully.", { customer });
    } catch (error) {
        console.error("Get Customer Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const changeCustomerActiveStatus = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid customer ID provided.");
        }

        const existingCustomer = await Customer.findOne({ _id: id, isDelete: false });
        if (!existingCustomer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found.");
        }

        // DEF-011: IDOR check - only creator or ADMIN can modify
        const requestingUserId = req.user?._id?.toString() || req.userId?.toString();
        const isOwner = existingCustomer.createdBy && requestingUserId && existingCustomer.createdBy.toString() === requestingUserId;
        const isAdmin = req.user?.role === "ADMIN";

        if (!isOwner && !isAdmin && existingCustomer.createdBy) {
            return errorResponse(res, 403, "FORBIDDEN", "You do not have permission to modify this customer.");
        }

        const customer = await Customer.findByIdAndUpdate(
            id,
            { $set: { isActive: !existingCustomer.isActive } },
            { returnDocument: 'after' }
        ).populate("createdBy", "_id name email");

        return successResponse(res, 200, "Customer status changed successfully.", { customer });
    } catch (error) {
        console.error("Change Active Status Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const deleteCustomer = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid customer ID provided.");
        }

        const existingCustomer = await Customer.findOne({ _id: id, isDelete: false });
        if (!existingCustomer) {
            return errorResponse(res, 404, "CUSTOMER_NOT_FOUND", "Customer not found or already deleted.");
        }

        // DEF-014: Prevent deletion of customer with active debt
        if (Number(existingCustomer.receivableAmount || 0) > 0 || Number(existingCustomer.payableAmount || 0) > 0) {
            return errorResponse(
                res,
                400,
                "PRECONDITION_FAILED",
                "Cannot delete customer with outstanding receivable or payable debt."
            );
        }

        const customer = await Customer.findByIdAndUpdate(
            id,
            { $set: { isDelete: true, isActive: false } },
            { returnDocument: 'after' }
        ).populate("createdBy", "_id name email");

        return successResponse(res, 200, "Customer deleted successfully.", { customer });
    } catch (error) {
        console.error("Delete Customer Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};