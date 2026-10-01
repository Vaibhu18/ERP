import { useState } from "react";
import { Check } from "lucide-react";
import { FilterSelect, FILTER_CONTROL } from "@/components/page/FilterBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DASHBOARD_PRESETS, formatDateToISO } from "@/utils/dateUtils";
import { cn } from "@/lib/utils";
import { useDashboard } from "../dashboardContext";

const OPTIONS = [...DASHBOARD_PRESETS.map((preset) => ({ value: preset.id, label: preset.label })), { value: "custom", label: "Custom range" }];
const MAX_DAYS = 366;

const spanInDays = (start, end) => Math.round((new Date(end) - new Date(start)) / 86400000) + 1;

/** One period control that scopes every figure on the page: quick presets, or a custom from/to. */
const RangeFilter = () => {
    const { range, selectPreset, selectCustomRange } = useDashboard();
    const [choosingCustom, setChoosingCustom] = useState(false);
    const [startDate, setStartDate] = useState(range.startDate);
    const [endDate, setEndDate] = useState(range.endDate);
    const today = formatDateToISO(new Date());

    const showCustom = choosingCustom || range.id === "custom";
    const orderError =
        !startDate || !endDate || startDate > endDate
            ? "Start date must be on or before the end date."
            : spanInDays(startDate, endDate) > MAX_DAYS
              ? `Choose a range of at most ${MAX_DAYS} days.`
              : "";
    const isDirty = startDate !== range.startDate || endDate !== range.endDate || range.id !== "custom";

    const handleSelect = (value) => {
        if (value === "custom") {
            setStartDate(range.startDate);
            setEndDate(range.endDate);
            setChoosingCustom(true);
            return;
        }
        setChoosingCustom(false);
        selectPreset(value);
    };

    const handleApply = (event) => {
        event.preventDefault();
        if (orderError || !isDirty) return;
        selectCustomRange({ startDate, endDate });
        setChoosingCustom(false);
    };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
                label="Period"
                value={showCustom ? "custom" : range.id}
                onChange={handleSelect}
                options={OPTIONS}
                allValue="thisMonth"
            />

            {showCustom && (
                <form onSubmit={handleApply} className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2">
                        <span className="text-[13px] text-muted-foreground">From</span>
                        <Input
                            type="date"
                            value={startDate}
                            max={endDate || today}
                            onChange={(event) => setStartDate(event.target.value)}
                            aria-invalid={Boolean(orderError)}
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
                            onChange={(event) => setEndDate(event.target.value)}
                            aria-invalid={Boolean(orderError)}
                            className={cn(FILTER_CONTROL, "w-38 px-2.5")}
                        />
                    </label>
                    <Button type="submit" disabled={Boolean(orderError) || !isDirty} className="h-9 cursor-pointer px-3.5 text-[13px]">
                        <Check className="size-4" />
                        Apply
                    </Button>
                    {orderError && (
                        <span role="alert" className="text-xs font-medium text-negative">
                            {orderError}
                        </span>
                    )}
                </form>
            )}
        </div>
    );
};

export default RangeFilter;
