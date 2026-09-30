export const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

/** Local "YYYY-MM-DD" (the API stores dates as calendar days). */
export const toDateStr = (year, monthIndex, day) =>
    `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export const todayDateStr = () => {
    const now = new Date();
    return toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
};

/** "2026-09-30" → { year, monthIndex, day } */
export const parseDateStr = (dateStr) => {
    const [year, month, day] = String(dateStr).split("-").map(Number);
    return { year, monthIndex: month - 1, day };
};

/** "Tue, 30 Sept 2026" */
export const formatDayLabel = (dateStr, { weekday = "short" } = {}) => {
    const { year, monthIndex, day } = parseDateStr(dateStr);
    return new Date(year, monthIndex, day).toLocaleDateString("en-IN", {
        weekday,
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

/** Every day of the month with display flags. Future days cannot be marked (the API rejects them). */
export const getMonthDays = (year, monthIndex, todayStr = todayDateStr()) => {
    const total = new Date(year, monthIndex + 1, 0).getDate();
    return Array.from({ length: total }, (_, i) => {
        const day = i + 1;
        const date = new Date(year, monthIndex, day);
        const dateStr = toDateStr(year, monthIndex, day);
        return {
            day,
            index: i,
            dateStr,
            dayName: date.toLocaleDateString("en-US", { weekday: "short" }),
            isSunday: date.getDay() === 0,
            isToday: dateStr === todayStr,
            isFuture: dateStr > todayStr,
        };
    });
};

/**
 * Attendance codes returned by the API per day: FD, HD, or A.
 * "A" also means "not marked" — marking Absent removes the record.
 */
export const STATUS = {
    FD: {
        code: "FD",
        api: "Full Day",
        label: "Full Day",
        short: "Full",
        units: 1,
        chip: "bg-emerald-500/12 text-emerald-700 ring-emerald-600/20 dark:text-emerald-400 dark:ring-emerald-400/25",
        active: "bg-emerald-500/15 text-emerald-700 ring-emerald-600/35 dark:text-emerald-300 dark:ring-emerald-400/35",
        dot: "bg-emerald-500",
        text: "text-emerald-700 dark:text-emerald-400",
    },
    HD: {
        code: "HD",
        api: "Half Day",
        label: "Half Day",
        short: "Half",
        units: 0.5,
        chip: "bg-amber-500/15 text-amber-700 ring-amber-600/20 dark:text-amber-400 dark:ring-amber-400/25",
        active: "bg-amber-500/15 text-amber-700 ring-amber-600/35 dark:text-amber-300 dark:ring-amber-400/35",
        dot: "bg-amber-500",
        text: "text-amber-700 dark:text-amber-400",
    },
    A: {
        code: "A",
        api: "Absent",
        label: "Absent",
        short: "Absent",
        units: 0,
        chip: "bg-rose-500/12 text-rose-700 ring-rose-600/20 dark:text-rose-400 dark:ring-rose-400/25",
        active: "bg-rose-500/12 text-rose-700 ring-rose-600/35 dark:text-rose-300 dark:ring-rose-400/35",
        dot: "bg-rose-500",
        text: "text-rose-700 dark:text-rose-400",
    },
};

export const STATUS_ORDER = ["FD", "HD", "A"];

export const codeOf = (value) => (value === "FD" || value === "HD" ? value : "A");

/** Working days (Mon–Sat) in the month up to and including today; Sunday is the weekly off. */
export const workingDaysIn = (monthDays) => monthDays.filter((d) => !d.isFuture && !d.isSunday).length;

/** A day with no attendance that is a Sunday is a weekly off, not an absence. */
export const isOff = (day, value) => day.isSunday && codeOf(value) === "A";

/**
 * Month totals for one employee. Only days up to today count; an unmarked Sunday is an off day,
 * but a Sunday that was worked still counts as present.
 */
export const summarize = (attendance = [], monthDays) => {
    let fullDays = 0;
    let halfDays = 0;
    let absent = 0;
    for (const day of monthDays) {
        if (day.isFuture) continue;
        const code = codeOf(attendance[day.index]);
        if (code === "FD") fullDays++;
        else if (code === "HD") halfDays++;
        else if (!day.isSunday) absent++;
    }
    return { fullDays, halfDays, absent, payableDays: fullDays + halfDays * 0.5 };
};

/** Copy of an employee row with one day changed and totals recomputed (for optimistic updates). */
export const withDayStatus = (employee, dayIndex, code) => {
    const attendance = [...(employee.attendance || [])];
    attendance[dayIndex] = code;
    return {
        ...employee,
        attendance,
        fullDay: attendance.filter((c) => c === "FD").length,
        halfDays: attendance.filter((c) => c === "HD").length,
    };
};

export const initials = (name = "") =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("") || "?";
