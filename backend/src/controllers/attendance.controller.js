import mongoose from "mongoose";
import Employee from "../models/employee.model.js";
import Attendance from "../models/attendance.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { parseAndValidateDateRange } from "../utils/date.js";
import { normalizeToUtcMidnight } from "../utils/date.js";

export const markAttendance = async (req, res) => {
    try {
        const { date, empId, status } = req.body;

        if (!mongoose.Types.ObjectId.isValid(empId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const existingEmployee = await Employee.exists({ _id: empId, isActive: true, isDelete: false });
        if (!existingEmployee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found or inactive.");
        }

        const existingAttendance = await Attendance.findOne({ empId, date: normalizedDate });

        if (status === "Absent" || status === "Unmark") {
            if (existingAttendance) {
                await Attendance.findByIdAndUpdate(existingAttendance._id, { isDelete: true });
            }
            return successResponse(res, 200, "Attendance unmarked successfully.");
        }

        if (existingAttendance) {
            const updated = await Attendance.findByIdAndUpdate(
                existingAttendance._id,
                { status, isDelete: false },
                { returnDocument: "after", runValidators: true }
            );
            return successResponse(res, 200, "Attendance updated successfully.", { attendance: updated });
        }

        const attendance = await Attendance.create({
            date: normalizedDate,
            empId,
            status,
            createdBy: req.user._id || req.userId
        });

        return successResponse(res, 201, "Attendance added successfully.", { attendance });
    } catch (error) {
        if (error?.code === 11000) {
            // Handle race condition with duplicate key
            try {
                const { date, empId, status } = req.body;
                const normalizedDate = normalizeToUtcMidnight(date);
                const updated = await Attendance.findOneAndUpdate(
                    { empId, date: normalizedDate },
                    { status, isDelete: false },
                    { returnDocument: "after", runValidators: true }
                );
                return successResponse(res, 200, "Attendance updated successfully.", { attendance: updated });
            } catch (innerErr) {
                console.error("Attendance duplicate recovery error:", innerErr);
            }
        }
        console.error("Add/Update Attendance Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const updateAttendance = async (req, res) => {
    try {
        const { id } = req.params;
        const { date, empId, status } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid attendance ID provided.");
        }

        if (!mongoose.Types.ObjectId.isValid(empId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const normalizedDate = normalizeToUtcMidnight(date);
        if (!normalizedDate) {
            return errorResponse(res, 400, "INVALID_DATE", "Please provide a valid date.");
        }

        const attendance = await Attendance.findById(id);
        if (!attendance) {
            return errorResponse(res, 404, "ATTENDANCE_NOT_FOUND", "Attendance record not found.");
        }

        if (status === "Absent" || status === "Unmark") {
            await Attendance.findByIdAndUpdate(id, { isDelete: true });
            return successResponse(res, 200, "Attendance unmarked successfully.");
        }

        const updateAttendance = await Attendance.findByIdAndUpdate(
            id,
            { date: normalizedDate, empId, status, isDelete: false },
            { returnDocument: 'after', runValidators: true }
        );

        return successResponse(res, 200, "Attendance updated successfully.", { updateAttendance });
    } catch (error) {
        console.error("Update Attendance Controller Error: ", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

// Helper to format attendance structure for a single employee
const formatEmployeeAttendance = (employee, records = [], totalDays, startUtc) => {
    const attendance = Array(totalDays).fill("A");
    let fullDay = 0;
    let halfDays = 0;

    for (const record of records) {
        const recordDate = new Date(record.date);
        const recordUtc = Date.UTC(
            recordDate.getUTCFullYear(),
            recordDate.getUTCMonth(),
            recordDate.getUTCDate()
        );
        const dayIndex = Math.floor((recordUtc - startUtc) / (1000 * 60 * 60 * 24));

        if (dayIndex >= 0 && dayIndex < totalDays) {
            if (record.status === "Full Day") {
                attendance[dayIndex] = "FD";
                fullDay += 1;
            } else if (record.status === "Half Day") {
                attendance[dayIndex] = "HD";
                halfDays += 1;
            }
        }
    }

    return {
        _id: employee._id,
        name: employee.name,
        attendance,
        fullDay,
        halfDays,
    };
};

export const getAllEmployeesAttendance = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRangeResult = parseAndValidateDateRange(startDate, endDate);
        if (dateRangeResult.error) {
            const { status, code, message } = dateRangeResult.error;
            return errorResponse(res, status, code, message);
        }

        const { start, end, totalDays, startUtc } = dateRangeResult;

        const [activeEmployees, attendances] = await Promise.all([
            Employee.find({ isActive: true, isDelete: false }).select("_id name").lean(),
            Attendance.find({
                isDelete: false,
                date: { $gte: start, $lte: end },
            }).select("empId date status").lean(),
        ]);

        const recordsByEmployee = new Map();
        for (const record of attendances) {
            if (!record.empId) continue;
            const empIdStr = record.empId.toString();
            const list = recordsByEmployee.get(empIdStr);
            if (list) {
                list.push(record);
            } else {
                recordsByEmployee.set(empIdStr, [record]);
            }
        }

        const attendance = activeEmployees.map((emp) =>
            formatEmployeeAttendance(
                emp,
                recordsByEmployee.get(emp._id.toString()) || [],
                totalDays,
                startUtc
            )
        );

        return successResponse(res, 200, "Attendances fetched successfully.", { attendance });
    } catch (error) {
        console.error("Get All Employees Attendance Controller Error:", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

export const getEmployeeAttendanceById = async (req, res) => {
    try {
        const { id: employeeId } = req.params;
        const { startDate, endDate } = req.query;

        if (!mongoose.Types.ObjectId.isValid(employeeId)) {
            return errorResponse(res, 400, "INVALID_ID", "Invalid employee ID provided.");
        }

        const dateRangeResult = parseAndValidateDateRange(startDate, endDate);
        if (dateRangeResult.error) {
            const { status, code, message } = dateRangeResult.error;
            return errorResponse(res, status, code, message);
        }

        const { start, end, totalDays, startUtc } = dateRangeResult;

        const [employee, attendances] = await Promise.all([
            Employee.findOne({ _id: employeeId, isDelete: false }).select("_id name").lean(),
            Attendance.find({
                empId: employeeId,
                isDelete: false,
                date: { $gte: start, $lte: end },
            }).select("date status").lean(),
        ]);

        if (!employee) {
            return errorResponse(res, 404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
        }

        const attendance = formatEmployeeAttendance(employee, attendances, totalDays, startUtc);

        return successResponse(res, 200, "Attendance fetched successfully.", { attendance });
    } catch (error) {
        console.error("Get Employee Attendance Controller Error:", error?.message || error);
        return errorResponse(res, 500, "INTERNAL_SERVER_ERROR", "Something went wrong.");
    }
};

// Aliases for backward compatibility
export const getAllAttendance = getAllEmployeesAttendance;
export const getAttendance = getEmployeeAttendanceById;
