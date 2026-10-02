import mongoose from "mongoose";
import Account from "../models/account.model.js";
import Employee from "../models/employee.model.js";
import { giveAdvance, receiveAdvance } from "../services/advance.service.js";
import { sendError } from "../services/bill.service.js";
import { nextDocumentNumber } from "../services/documentNumber.service.js";
import { queueVoucherEmail } from "../services/email.service.js";
import { round2 } from "../services/ledger.service.js";
import { istTodayString, normalizeToUtcMidnight } from "../utils/date.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { HttpError, withTransaction } from "../utils/transaction.js";

const sendHttpError = (res, error) => errorResponse(res, error.status, error.code, error.message);

/** Fails early (before an employee is created) when the account cannot fund the opening advance. */
const assertAccountCanFund = async (amount) => {
    if (!(await Account.exists({}))) throw new HttpError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
    if (!(await Account.exists({ balance: { $gte: amount } }))) {
        throw new HttpError(400, "INSUFFICIENT_BALANCE", "Insufficient balance in the account to give this advance.");
    }
};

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
        const openingAdvance = round2(advancedAmount || 0);
        if (openingAdvance > 0) await assertAccountCanFund(openingAdvance);

        // The advance is not stored on the new employee directly: it is given through the same path as every
        // later advance (account debit, receivable, cash-book line and advance record), in one transaction
        const employeeData = {
            ...req.body,
            advancedAmount: 0,
            isDelete: false,
            createdBy: actingUserId,
        };

        if (panNoUpper) employeeData.panNo = panNoUpper;
        if (contactTrimmed) employeeData.contact = contactTrimmed;
        if (adharNoTrimmed) employeeData.adharNo = adharNoTrimmed;

        const { employeeId, advanceId } = await withTransaction(async (session) => {
            employeeData.employeeCode = await nextDocumentNumber("EMPLOYEE", session);
            const [created] = await Employee.create([employeeData], { session });

            let advance = null;
            if (openingAdvance > 0) {
                advance = await giveAdvance({
                    empId: created._id,
                    amount: openingAdvance,
                    date: normalizeToUtcMidnight(istTodayString()),
                    paymentMode: "Cash",
                    remark: "Opening advance given at registration",
                    userId: actingUserId,
                    session,
                });
            }
            return { employeeId: created._id, advanceId: advance?._id };
        });

        if (advanceId) queueVoucherEmail("ADVANCE", advanceId);

        const employee = await Employee.findById(employeeId);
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

        const { contact, adharNo, panNo } = req.body;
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

        // Sanitize update data to prevent mass-assignment
        const updateData = { ...req.body };
        // The advance moves cash and the receivable, so it changes only through "Give Advance" and Payroll recovery
        delete updateData.advancedAmount;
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

// ============================== Advances ==============================

/** Gives an advance to an employee at any time: account −, receivable +, employee advance +, cash-book line. */
export const giveEmployeeAdvance = async (req, res) => {
    const { id } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
    }

    try {
        const date = normalizeToUtcMidnight(req.body.date);
        if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid advance date.");

        const advance = await withTransaction((session) =>
            giveAdvance({
                empId: id,
                amount: req.body.amount,
                date,
                paymentMode: req.body.paymentMode || "Cash",
                remark: req.body.remark || "",
                userId,
                session,
            })
        );
        queueVoucherEmail("ADVANCE", advance._id);

        // The employee's new total advance, for the list to show
        const employee = await Employee.findById(id).lean();
        return successResponse(res, 201, "Advance given successfully.", { employee });
    } catch (error) {
        return sendError(res, error, "Give Employee Advance");
    }
};

/** The employee pays back (part of) their advance: account +, receivable −, employee advance −, Credit cash-book line. */
export const receiveEmployeeAdvance = async (req, res) => {
    const { id } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
    }

    try {
        const date = normalizeToUtcMidnight(req.body.date);
        if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid date.");

        const advance = await withTransaction((session) =>
            receiveAdvance({
                empId: id,
                amount: req.body.amount,
                date,
                paymentMode: req.body.paymentMode || "Cash",
                remark: req.body.remark || "",
                userId,
                session,
            })
        );
        queueVoucherEmail("ADVANCE", advance._id);

        // The employee's new pending advance, for the list to show
        const employee = await Employee.findById(id).lean();
        return successResponse(res, 201, "Advance received successfully.", { employee });
    } catch (error) {
        return sendError(res, error, "Receive Employee Advance");
    }
};
