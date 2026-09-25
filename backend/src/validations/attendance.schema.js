import { z } from "zod";
import { enumSchema, objectIdSchema, pastOrTodayDateSchema } from "./common.validation.js";
import { ATTENDANCE_STATUS } from "./constants.js";

export const attendanceSchema = z.object({
    date: pastOrTodayDateSchema("Attendance date"),
    empId: objectIdSchema("Employee ID"),
    status: enumSchema("Status", ATTENDANCE_STATUS)
});

export const updateAttendanceSchema = attendanceSchema;