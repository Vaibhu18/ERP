/**
 * Utility functions for Date and Date-range calculations
 */

/**
 * Indian financial year (April–March) label for a date, e.g. "FY 26–27".
 */
export const getFinancialYearLabel = (d = new Date()) => {
  const startYear = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  const short = (y) => String(y).slice(-2);
  return `FY ${short(startYear)}–${short(startYear + 1)}`;
};

export const formatDateToISO = (d) => {
  if (!d) return "";
  const date = d instanceof Date ? d : new Date(d);
  if (isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Returns the default 30-day range (today and 30 days prior).
 * E.g., if today is 16-09-2026, startDate is 17-08-2026 and endDate is 16-09-2026.
 */
export const getLast30DaysRange = () => {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - 30);

  return {
    startDate: formatDateToISO(start),
    endDate: formatDateToISO(today),
    label: "Last 30 Days",
  };
};

/**
 * Returns the start (1st) and end (last day) for a specific month and year.
 * @param {number|string} year - e.g. 2026
 * @param {number|string} monthIndex - 0-indexed (0 for Jan, 7 for Aug, 11 for Dec)
 */
export const getMonthRange = (year, monthIndex) => {
  const y = Number(year) || new Date().getFullYear();
  const m = Number(monthIndex);

  const start = new Date(y, m, 1);
  const end = new Date(y, m + 1, 0); // 0 gets the last day of the previous month

  return {
    startDate: formatDateToISO(start),
    endDate: formatDateToISO(end),
    label: `${MONTHS_LIST[m]?.label || "Month"} ${y}`,
  };
};

export const MONTHS_LIST = [
  { value: "0", label: "January" },
  { value: "1", label: "February" },
  { value: "2", label: "March" },
  { value: "3", label: "April" },
  { value: "4", label: "May" },
  { value: "5", label: "June" },
  { value: "6", label: "July" },
  { value: "7", label: "August" },
  { value: "8", label: "September" },
  { value: "9", label: "October" },
  { value: "10", label: "November" },
  { value: "11", label: "December" },
];

/**
 * Generate year options (past 5 years to current year + 1)
 */
export const getYearOptions = () => {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear + 1; y >= currentYear - 5; y--) {
    years.push({ value: String(y), label: String(y) });
  }
  return years;
};

/**
 * Quick ranges for the dashboard. Each runs up to today so the numbers match what the module pages show.
 * `getDashboardPreset(id)` is evaluated when chosen, so "today" never goes stale in a long-open tab.
 */
export const DASHBOARD_PRESETS = [
  { id: "today", label: "Today" },
  { id: "last7", label: "Last 7 days" },
  { id: "thisMonth", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "thisFY", label: "This financial year" },
];

export const getDashboardPreset = (id, now = new Date()) => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const preset = DASHBOARD_PRESETS.find((p) => p.id === id) || DASHBOARD_PRESETS[2];
  let start = today;
  let end = today;

  if (preset.id === "last7") {
    start = new Date(today);
    start.setDate(today.getDate() - 6);
  } else if (preset.id === "thisMonth") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (preset.id === "lastMonth") {
    start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    end = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (preset.id === "thisFY") {
    const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
    start = new Date(fyStartYear, 3, 1);
  }

  return { id: preset.id, label: preset.label, startDate: formatDateToISO(start), endDate: formatDateToISO(end) };
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Label for a dashboard chart bucket. Keys are "YYYY-MM-DD" (day, or the Monday of a week) or "YYYY-MM" (month).
 * `long` is for tooltips and tables, the short form for axis ticks.
 */
export const formatBucketLabel = (granularity, key, long = false) => {
  if (granularity === "month") {
    const [y, m] = key.split("-").map(Number);
    return long ? `${MONTH_SHORT[m - 1]} ${y}` : `${MONTH_SHORT[m - 1]} ${String(y).slice(-2)}`;
  }
  const [y, m, d] = key.split("-").map(Number);
  const day = `${String(d).padStart(2, "0")} ${MONTH_SHORT[m - 1]}`;
  if (granularity === "week") return long ? `Week of ${day} ${y}` : day;
  return long ? `${day} ${y}` : day;
};
