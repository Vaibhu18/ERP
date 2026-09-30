import { useMemo, useState } from "react";
import { HiOutlineArrowPath, HiOutlineCheck } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FILTER_CONTROL } from "@/components/page/FilterBar";
import { formatDateToISO, getLast30DaysRange } from "@/utils/dateUtils";
import { cn } from "@/lib/utils";

/**
 * Date range filter: editable start and end dates, applied with "Apply".
 * Defaults to the last 30 days (today and the 30 days before it); "Reset" returns there.
 * `onChange({ startDate, endDate, label })` fires only on Apply or Reset.
 */
const DateFilter = ({ value, onChange, className }) => {
    const defaults = useMemo(() => getLast30DaysRange(), []);
    const today = useMemo(() => formatDateToISO(new Date()), []);

    const [startDate, setStartDate] = useState(value?.startDate || defaults.startDate);
    const [endDate, setEndDate] = useState(value?.endDate || defaults.endDate);

    const appliedStart = value?.startDate || defaults.startDate;
    const appliedEnd = value?.endDate || defaults.endDate;

    const isValid = Boolean(startDate && endDate && startDate <= endDate);
    const isDirty = startDate !== appliedStart || endDate !== appliedEnd;
    const isDefault =
        startDate === defaults.startDate &&
        endDate === defaults.endDate &&
        appliedStart === defaults.startDate &&
        appliedEnd === defaults.endDate;

    const handleApply = (event) => {
        event.preventDefault();
        if (!isValid || !isDirty) return;
        const isLast30 = startDate === defaults.startDate && endDate === defaults.endDate;
        onChange?.({ startDate, endDate, label: isLast30 ? defaults.label : "Custom Range" });
    };

    const handleReset = () => {
        setStartDate(defaults.startDate);
        setEndDate(defaults.endDate);
        onChange?.({ startDate: defaults.startDate, endDate: defaults.endDate, label: defaults.label });
    };

    return (
        <form onSubmit={handleApply} className={cn("flex flex-wrap items-center gap-2", className)}>
            <label className="flex items-center gap-2">
                <span className="text-[13px] text-muted-foreground">From</span>
                <Input
                    type="date"
                    value={startDate}
                    max={endDate || today}
                    onChange={(e) => setStartDate(e.target.value)}
                    aria-invalid={!isValid}
                    className={cn(FILTER_CONTROL, "w-38 px-2.5")}
                />
            </label>

            <label className="flex items-center gap-2">
                <span className="text-[13px] text-muted-foreground">To</span>
                <Input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    max={today}
                    onChange={(e) => setEndDate(e.target.value)}
                    aria-invalid={!isValid}
                    className={cn(FILTER_CONTROL, "w-38 px-2.5")}
                />
            </label>

            <Button type="submit" disabled={!isValid || !isDirty} className="h-9 cursor-pointer px-3.5 text-[13px]">
                <HiOutlineCheck className="size-4" />
                <span>Apply</span>
            </Button>

            <Button
                type="button"
                variant="outline"
                onClick={handleReset}
                disabled={isDefault}
                title="Back to the last 30 days"
                className="h-9 cursor-pointer px-3.5 text-[13px]"
            >
                <HiOutlineArrowPath className="size-4" />
                <span>Reset</span>
            </Button>

            {!isValid && (
                <span role="alert" className="text-xs font-medium text-destructive">
                    Start date must be on or before the end date.
                </span>
            )}
        </form>
    );
};

export default DateFilter;
