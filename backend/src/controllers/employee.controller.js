import mongoose from "mongoose";
import Employee from "../models/employee.model.js";
import { nextDocumentNumber } from "../services/documentNumber.service.js";
import { errorResponse, successResponse } from "../utils/response.js";
import Account from "../models/account.model.js";
import { round2 } from "../services/ledger.service.js";
import { HttpError } from "../utils/transaction.js";

/**
 * Moves cash and the staff-advance receivable together in one atomic update:
 * a positive delta lends more to the employee (cash out), a negative delta takes advance back (cash in).
 * Throws when the account is missing or cannot cover a new advance.
 */
const applyAdvanceDelta = async (delta, userId) => {
    const amount = round2(delta);
    if (amount === 0) return;

    const updated = await Account.findOneAndUpdate(
        amount > 0 ? { balance: { $gte: amount } } : {},
        { $inc: { balance: -amount, receivableAmount: amount }, $set: { updatedBy: userId } },
        { returnDocument: "after" }
    );
    if (updated) return;

    if (!(await Account.exists({}))) {
        throw new HttpError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
    }
    throw new HttpError(400, "INSUFFICIENT_BALANCE", "Insufficient balance in the account.");
};

const sendHttpError = (res, error) => errorResponse(res, error.status, error.code, error.message);

export const registerEmployee = async (req, res) => {
    try {
        const { contact, adharNo, panNo, advancedAmount } = req.body;
        const panNoUpper = panNo ? panNo.trim().toUpperCase() : null;
        const contactTrimmed = contact ? contact.trim() : null;
        const adharNoTrimmed = adharNo ? adharNo.trim() : null;

        const [existingContact, existingAdhar, existingPan] = await Promise.all([
            contactTrimmed ? Employee.exists({ contact: contactTrimmed, isDelete: false }) : null,
            adharNoTrimmed ? Employee.exists({ adharNo: adharNoTrimmed, isDelete: false }) : null,
            panNoUpper ? Employee.exists({ panNo: panNoUpper, isDelete: false }) : null,
        ]);

        if (existingContact) {
            return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "An employee with this contact number already exists.");
        }

        if (existingAdhar) {
            return errorResponse(res, 409, "AADHAAR_ALREADY_EXISTS", "An employee with this Aadhaar number already exists.");
        }

        if (existingPan) {
            return errorResponse(res, 409, "PAN_ALREADY_EXISTS", "An employee with this PAN number already exists.");
        }

        const actingUserId = req.user._id || req.userId;
        if (advancedAmount > 0) {
            await applyAdvanceDelta(advancedAmount, actingUserId);
        }

        const employeeData = {
            ...req.body,
            isDelete: false,
            createdBy: req.user._id || req.userId,
        };

        if (panNoUpper) employeeData.panNo = panNoUpper;
        if (contactTrimmed) employeeData.contact = contactTrimmed;
        if (adharNoTrimmed) employeeData.adharNo = adharNoTrimmed;

        let employee;

        try {
            employeeData.employeeCode = await nextDocumentNumber("EMPLOYEE");
            employee = await Employee.create(employeeData);
        } catch (error) {
            // The employee was never created, so give the advance back
            if (advancedAmount > 0) {
                await applyAdvanceDelta(-advancedAmount, actingUserId).catch((rollbackError) =>
                    console.error("CRITICAL: Employee advance rollback failed: ", rollbackError?.message || rollbackError)
                );
            }
            if (error?.code === 11000) throw error;
            return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Failed to create employee.");
        }

        return successResponse(res, 201, "Employee registered successfully.", { employee });
    } catch (error) {
        if (error instanceof HttpError) return sendHttpError(res, error);
        if (error?.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0];
            if (field === "contact") {
                return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "An employee with this contact number already exists.");
            }
            if (field === "adharNo") {
                return errorResponse(res, 409, "AADHAAR_ALREADY_EXISTS", "An employee with this Aadhaar number already exists.");
            }
            if (field === "panNo") {
                return errorResponse(res, 409, "PAN_ALREADY_EXISTS", "An employee with this PAN number already exists.");
            }
            return errorResponse(res, 409, "EMPLOYEE_ALREADY_EXISTS", "An employee with this information already exists.");
        }
        console.error("Employee Register Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const updateEmployee = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const existingEmployee = await Employee.findOne({ _id: id, isDelete: false });
        if (!existingEmployee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
        }

        // DEF-011: IDOR check - only creator or ADMIN can update
        const requestingUserId = req.user?._id?.toString() || req.userId?.toString();
        const isOwner = existingEmployee.createdBy && requestingUserId && existingEmployee.createdBy.toString() === requestingUserId;
        const isAdmin = req.user?.role === "ADMIN";

        if (!isOwner && !isAdmin && existingEmployee.createdBy) {
            return errorResponse(res, 403, "FORBIDDEN", "You do not have permission to update this employee.");
        }

        const { contact, adharNo, panNo, advancedAmount } = req.body;
        const panNoUpper = panNo ? panNo.trim().toUpperCase() : null;
        const contactTrimmed = contact ? contact.trim() : null;
        const adharNoTrimmed = adharNo ? adharNo.trim() : null;

        if (contactTrimmed || adharNoTrimmed || panNoUpper) {
            const [duplicateContact, duplicateAdhar, duplicatePan] = await Promise.all([
                contactTrimmed ? Employee.findOne({ contact: contactTrimmed, _id: { $ne: id }, isDelete: false }) : null,
                adharNoTrimmed ? Employee.findOne({ adharNo: adharNoTrimmed, _id: { $ne: id }, isDelete: false }) : null,
                panNoUpper ? Employee.findOne({ panNo: panNoUpper, _id: { $ne: id }, isDelete: false }) : null,
            ]);

            if (duplicateContact) {
                return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "Another employee with this contact number already exists.");
            }

            if (duplicateAdhar) {
                return errorResponse(res, 409, "AADHAAR_ALREADY_EXISTS", "Another employee with this Aadhaar number already exists.");
            }

            if (duplicatePan) {
                return errorResponse(res, 409, "PAN_ALREADY_EXISTS", "Another employee with this PAN number already exists.");
            }
        }

        const actingUserId = req.user._id || req.userId;
        const advanceDelta =
            advancedAmount === undefined ? 0 : round2(advancedAmount - (existingEmployee.advancedAmount || 0));
        if (advanceDelta !== 0) {
            await applyAdvanceDelta(advanceDelta, actingUserId);
        }

        // Sanitize update data to prevent mass-assignment
        const updateData = { ...req.body };
        delete updateData._id;
        delete updateData.employeeCode;
        delete updateData.isDelete;
        delete updateData.createdBy;
        delete updateData.createdAt;
        delete updateData.updatedAt;

        if (panNoUpper) updateData.panNo = panNoUpper;
        if (contactTrimmed) updateData.contact = contactTrimmed;
        if (adharNoTrimmed) updateData.adharNo = adharNoTrimmed;

        let employee;

        try {
            employee = await Employee.findByIdAndUpdate(
                id,
                { $set: updateData },
                { returnDocument: 'after', runValidators: true }
            ).populate("createdBy", "_id name email");
        } catch (error) {
            // The employee was not updated, so undo the cash movement
            if (advanceDelta !== 0) {
                await applyAdvanceDelta(-advanceDelta, actingUserId).catch((rollbackError) =>
                    console.error("CRITICAL: Employee advance rollback failed: ", rollbackError?.message || rollbackError)
                );
            }
            if (error?.code === 11000) throw error;
            return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
        }

        return successResponse(res, 200, "Employee updated successfully.", { employee });
    } catch (error) {
        if (error instanceof HttpError) return sendHttpError(res, error);
        if (error?.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0];
            if (field === "contact") {
                return errorResponse(res, 409, "CONTACT_ALREADY_EXISTS", "Another employee with this contact number already exists.");
            }
            if (field === "adharNo") {
                return errorResponse(res, 409, "AADHAAR_ALREADY_EXISTS", "Another employee with this Aadhaar number already exists.");
            }
            if (field === "panNo") {
                return errorResponse(res, 409, "PAN_ALREADY_EXISTS", "Another employee with this PAN number already exists.");
            }
            return errorResponse(res, 409, "EMPLOYEE_ALREADY_EXISTS", "Another employee with this information already exists.");
        }
        console.error("Update Employee Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getAllEmployees = async (req, res) => {
    try {
        const hasPaging = req.query.page !== undefined || req.query.limit !== undefined;
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));

        const filter = { isDelete: false };
        const totalCount = await Employee.countDocuments(filter);

        let query = Employee.find(filter)
            .populate("createdBy", "_id name email")
            .sort({ createdAt: -1 });

        if (hasPaging) {
            const skip = (page - 1) * limit;
            query = query.skip(skip).limit(limit);
        }

        const employees = await query.lean();

        const responseData = {
            employees,
            totalCount,
        };

        if (hasPaging) {
            responseData.page = page;
            responseData.limit = limit;
            responseData.totalPages = Math.ceil(totalCount / limit) || 1;
        }

        return successResponse(res, 200, "Employees fetched successfully.", responseData);
    } catch (error) {
        console.error("Get All Employees Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const employee = await Employee.findOne({ _id: id, isDelete: false })
            .populate("createdBy", "_id name email")
            .lean();

        if (!employee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
        }
        return successResponse(res, 200, "Employee fetched successfully.", { employee });
    } catch (error) {
        console.error("Get Employee Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const changeEmployeeActiveStatus = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const existingEmployee = await Employee.findOne({ _id: id, isDelete: false });
        if (!existingEmployee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
        }

        // DEF-011: IDOR check - only creator or ADMIN can modify
        const requestingUserId = req.user?._id?.toString() || req.userId?.toString();
        const isOwner = existingEmployee.createdBy && requestingUserId && existingEmployee.createdBy.toString() === requestingUserId;
        const isAdmin = req.user?.role === "ADMIN";

        if (!isOwner && !isAdmin && existingEmployee.createdBy) {
            return errorResponse(res, 403, "FORBIDDEN", "You do not have permission to modify this employee.");
        }

        const employee = await Employee.findByIdAndUpdate(
            id,
            { $set: { isActive: !existingEmployee.isActive } },
            { returnDocument: 'after' }
        ).populate("createdBy", "_id name email");

        return successResponse(res, 200, "Employee status changed successfully.", { employee });
    } catch (error) {
        console.error("Change Active Status Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const deleteEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const existingEmployee = await Employee.findOne({ _id: id, isDelete: false });
        if (!existingEmployee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found or already deleted.");
        }

        // Referential integrity check - block deletion if employee has active advance
        if (Number(existingEmployee.advancedAmount || 0) > 0) {
            return errorResponse(
                res,
                400,
                "PRECONDITION_FAILED",
                "Cannot delete employee with outstanding advance balance."
            );
        }

        const employee = await Employee.findByIdAndUpdate(
            id,
            { $set: { isDelete: true, isActive: false } },
            { returnDocument: 'after' }
        ).populate("createdBy", "_id name email");

        return successResponse(res, 200, "Employee deleted successfully.", { employee });
    } catch (error) {
        console.error("Employee Delete Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};