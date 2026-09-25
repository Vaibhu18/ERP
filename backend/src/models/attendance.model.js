import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
    {
        date: {
            type: Date,
            required: [true, "Attendance date is required"],
            default: Date.now,
        },

        empId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: [true, "Employee reference ID is required."],
            index: true,
        },

        status: {
            type: String,
            required: [true, "Attendance status is required."],
            enum: {
                values: ["Half Day", "Full Day", "Absent", "Unmark"],
                message: "'{VALUE}' is not a valid attendance status. Choose Full Day, Half Day, Absent, or Unmark.",
            },
        },

        isDelete: {
            type: Boolean,
            default: false,
            index: true,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Created by user ID is required."],
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

attendanceSchema.index(
    { empId: 1, date: 1 },
    { unique: true, partialFilterExpression: { isDelete: false } }
);
attendanceSchema.index({ date: -1 });

const Attendance = mongoose.models.Attendance || mongoose.model("Attendance", attendanceSchema);

export default Attendance;
