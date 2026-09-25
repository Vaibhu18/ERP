export const parseAndValidateDateRange = (startDate, endDate) => {
    if (!startDate || !endDate) {
        return { error: { status: 400, code: "INVALID_DATE", message: "Please provide a start date and end date." } };
    }

    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T23:59:59.999Z`);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return { error: { status: 400, code: "INVALID_DATE", message: "Please provide valid start and end dates." } };
    }

    if (start > end) {
        return { error: { status: 400, code: "INVALID_DATE_RANGE", message: "Start date must be before or equal to end date." } };
    }

    const startUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
    const totalDays = Math.floor((endUtc - startUtc) / (1000 * 60 * 60 * 24)) + 1;

    return { start, end, totalDays, startUtc };
};

export const normalizeToUtcMidnight = (dateInput) => {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return null;
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};