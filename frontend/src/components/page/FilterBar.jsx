import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Shared look for every control that sits in a FilterBar. */
export const FILTER_CONTROL =
    "h-9 w-auto rounded-lg border-input bg-background dark:bg-input/30 text-[13px] font-medium shadow-xs";

/** One row of filters above a table: date range first, then page-specific selects. */
const FilterBar = ({ className, children }) => (
    <div role="group" aria-label="Filters" className={cn("flex flex-wrap items-center gap-2", className)}>
        {children}
    </div>
);

/**
 * A single-choice filter. `options`: [{ value, label }]; the option whose value equals
 * `allValue` means "no filter", any other choice is highlighted as active.
 */
export const FilterSelect = ({ value, onChange, options, allValue = "ALL", label, className }) => {
    const active = value !== allValue;
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger
                aria-label={label}
                className={cn(
                    FILTER_CONTROL,
                    "min-w-36 gap-2",
                    active && "border-primary/40 bg-primary/5 text-primary",
                    className,
                )}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
                {options.map((option) => (
                    <SelectItem key={option.value} value={option.value} className="cursor-pointer text-[13px]">
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
};

export default FilterBar;
