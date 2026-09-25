import { useState, useEffect, useMemo } from "react";
import { Calendar as CalendarIcon, CalendarDays, Clock, Filter, Sparkles } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  getLast30DaysRange,
  getMonthRange,
  MONTHS_LIST,
  getYearOptions,
} from "@/utils/dateUtils";
import { cn } from "@/lib/utils";

/**
 * Reusable, responsive DateFilter component
 * Options:
 * 1. "last30" (Default: Last 30 Days)
 * 2. "month" (Month-wise e.g. August 2026 -> 01-08-2026 to 31-08-2026)
 * 3. "custom" (Custom date range from start to end)
 */
const DateFilter = ({
  value,
  onChange,
  className,
}) => {
  const currentYear = new Date().getFullYear();
  const currentMonthIndex = new Date().getMonth();

  const [mode, setMode] = useState(value?.mode || "last30");
  const [selectedMonth, setSelectedMonth] = useState(
    value?.month !== undefined ? String(value.month) : String(currentMonthIndex)
  );
  const [selectedYear, setSelectedYear] = useState(
    value?.year ? String(value.year) : String(currentYear)
  );
  const [customStartDate, setCustomStartDate] = useState(
    value?.startDate || getLast30DaysRange().startDate
  );
  const [customEndDate, setCustomEndDate] = useState(
    value?.endDate || getLast30DaysRange().endDate
  );

  const yearOptions = useMemo(() => getYearOptions(), []);

  // Compute start and end date based on active mode
  useEffect(() => {
    let range;
    if (mode === "last30") {
      range = getLast30DaysRange();
    } else if (mode === "month") {
      range = getMonthRange(selectedYear, selectedMonth);
    } else if (mode === "custom") {
      range = {
        startDate: customStartDate,
        endDate: customEndDate,
        label: "Custom Range",
      };
    }

    if (range && onChange) {
      onChange({
        startDate: range.startDate,
        endDate: range.endDate,
        mode,
        month: selectedMonth,
        year: selectedYear,
        label: range.label,
      });
    }
  }, [mode, selectedMonth, selectedYear, customStartDate, customEndDate]);

  // Formatted date preview for display
  const datePreview = useMemo(() => {
    let startStr = customStartDate;
    let endStr = customEndDate;

    if (mode === "last30") {
      const r = getLast30DaysRange();
      startStr = r.startDate;
      endStr = r.endDate;
    } else if (mode === "month") {
      const r = getMonthRange(selectedYear, selectedMonth);
      startStr = r.startDate;
      endStr = r.endDate;
    }

    if (!startStr || !endStr) return "";

    try {
      const s = new Date(startStr).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const e = new Date(endStr).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      return `${s} – ${e}`;
    } catch {
      return `${startStr} to ${endStr}`;
    }
  }, [mode, selectedMonth, selectedYear, customStartDate, customEndDate]);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 p-1.5 bg-card/60 backdrop-blur-md rounded-xl border border-border/70 shadow-2xs transition-all",
        className
      )}
    >
      {/* Mode Selector Pill / Dropdown */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Select value={mode} onValueChange={(val) => setMode(val)}>
          <SelectTrigger className="h-8 px-2.5 text-xs font-semibold bg-background/90 border-border/80 rounded-lg shadow-2xs hover:bg-muted/50 focus:ring-1 focus:ring-primary/30 min-w-[125px]">
            <div className="flex items-center gap-1.5">
              <Filter className="size-3 text-muted-foreground shrink-0" />
              <SelectValue placeholder="Date Filter" />
            </div>
          </SelectTrigger>
          <SelectContent className="rounded-xl border-border/80">
            <SelectItem value="last30" className="text-xs cursor-pointer py-2 font-medium">
              <div className="flex items-center gap-2">
                <Clock className="size-3.5 text-orange-500" />
                <span>Last 30 Days</span>
              </div>
            </SelectItem>
            <SelectItem value="month" className="text-xs cursor-pointer py-2 font-medium">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-3.5 text-blue-500" />
                <span>Month Wise</span>
              </div>
            </SelectItem>
            <SelectItem value="custom" className="text-xs cursor-pointer py-2 font-medium">
              <div className="flex items-center gap-2">
                <CalendarIcon className="size-3.5 text-emerald-500" />
                <span>Custom Range</span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Mode: Month Wise -> Month & Year Dropdowns */}
      {mode === "month" && (
        <div className="flex flex-wrap items-center gap-1.5 animate-in fade-in zoom-in-95 duration-150">
          <Select
            value={selectedMonth}
            onValueChange={(val) => setSelectedMonth(val)}
          >
            <SelectTrigger className="h-8 px-2.5 text-xs font-medium bg-background/90 border-border/80 rounded-lg min-w-[110px]">
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border/80 max-h-56">
              {MONTHS_LIST.map((m) => (
                <SelectItem key={m.value} value={m.value} className="text-xs cursor-pointer py-1.5">
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={selectedYear}
            onValueChange={(val) => setSelectedYear(val)}
          >
            <SelectTrigger className="h-8 px-2.5 text-xs font-medium bg-background/90 border-border/80 rounded-lg min-w-[85px]">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border/80">
              {yearOptions.map((y) => (
                <SelectItem key={y.value} value={y.value} className="text-xs cursor-pointer py-1.5">
                  {y.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Mode: Custom Range -> Start & End Date Inputs */}
      {mode === "custom" && (
        <div className="flex flex-wrap items-center gap-1.5 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center gap-1 bg-background/90 border border-border/80 rounded-lg px-2 h-8">
            <span className="text-[10px] uppercase font-bold text-muted-foreground/70">From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="bg-transparent text-xs text-foreground font-medium focus:outline-none w-[115px]"
            />
          </div>

          <span className="text-xs text-muted-foreground font-medium px-0.5">to</span>

          <div className="flex items-center gap-1 bg-background/90 border border-border/80 rounded-lg px-2 h-8">
            <span className="text-[10px] uppercase font-bold text-muted-foreground/70">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="bg-transparent text-xs text-foreground font-medium focus:outline-none w-[115px]"
            />
          </div>
        </div>
      )}

      {/* Active Range Preview Pill */}
      {datePreview && (
        <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-muted/60 text-foreground/80 border border-border/60 ml-auto">
          <CalendarIcon className="size-3 text-primary shrink-0" />
          <span>{datePreview}</span>
        </div>
      )}
    </div>
  );
};

export default DateFilter;
