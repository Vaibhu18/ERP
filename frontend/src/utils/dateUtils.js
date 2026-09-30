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
