import { useState, useRef, useEffect, useMemo } from "react";
import { Check, ChevronsUpDown, Search, X } from "lucide-react";
import { cn } from "cn";

export function SearchableSelect({
    options = [],
    value = "",
    onChange,
    placeholder = "Select option...",
    searchPlaceholder = "Search...",
    emptyText = "No options found.",
    className = "",
    disabled = false,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const containerRef = useRef(null);
    const inputRef = useRef(null);

    // Selected option
    const selectedOption = useMemo(() => {
        return options.find((opt) => String(opt.value) === String(value));
    }, [options, value]);

    // Filter options based on query
    const filteredOptions = useMemo(() => {
        if (!searchQuery.trim()) return options;
        const q = searchQuery.toLowerCase().trim();
        return options.filter((opt) => {
            const labelMatch = (opt.label || "").toLowerCase().includes(q);
            const subLabelMatch = (opt.subLabel || "").toLowerCase().includes(q);
            const badgeMatch = (opt.badge || "").toLowerCase().includes(q);
            return labelMatch || subLabelMatch || badgeMatch;
        });
    }, [options, searchQuery]);

    // Handle outside clicks to close dropdown
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
            // Auto focus search input when opened
            setTimeout(() => {
                inputRef.current?.focus();
            }, 50);
        }

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen]);

    // Reset query when closed
    const handleToggle = () => {
        if (disabled) return;
        if (!isOpen) {
            setSearchQuery("");
        }
        setIsOpen((prev) => !prev);
    };

    const handleSelect = (val) => {
        onChange?.(val);
        setIsOpen(false);
        setSearchQuery("");
    };

    return (
        <div ref={containerRef} className={cn("relative w-full", className)}>
            {/* Trigger Button */}
            <button
                type="button"
                disabled={disabled}
                onClick={handleToggle}
                className={cn(
                    "w-full h-10 px-3 py-2 rounded-lg border border-input bg-background dark:bg-input/30 text-sm text-foreground flex items-center justify-between text-left transition-all outline-none focus:border-ring focus:ring-3 focus:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer shadow-xs hover:bg-muted/30",
                    isOpen && "border-ring ring-3 ring-ring/50"
                )}
            >
                <div className="flex-1 min-w-0 pr-2">
                    {selectedOption ? (
                        <div className="flex items-center gap-2 truncate">
                            <span className="font-semibold text-foreground truncate">
                                {selectedOption.label}
                            </span>
                            {selectedOption.badge && (
                                <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                                    {selectedOption.badge}
                                </span>
                            )}
                            {selectedOption.subLabel && (
                                <span className="text-xs text-muted-foreground truncate hidden sm:inline">
                                    ({selectedOption.subLabel})
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="text-muted-foreground">{placeholder}</span>
                    )}
                </div>
                <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
            </button>

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute left-0 top-[calc(100%+4px)] z-50 w-full rounded-lg border border-border bg-popover text-popover-foreground shadow-lg overflow-hidden animate-in fade-in-50 zoom-in-95 duration-100">
                    {/* Search Field */}
                    <div className="p-2 border-b border-border/80 bg-muted/20">
                        <div className="relative flex items-center">
                            <Search className="absolute left-2.5 size-3.5 text-muted-foreground pointer-events-none" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="w-full h-8 pl-8 pr-7 text-xs bg-background dark:bg-input/30 rounded-md border border-input text-foreground outline-none focus:border-ring"
                                onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                        setIsOpen(false);
                                    } else if (e.key === "Enter" && filteredOptions.length > 0) {
                                        e.preventDefault();
                                        handleSelect(filteredOptions[0].value);
                                    }
                                }}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery("")}
                                    className="absolute right-2 p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Options List */}
                    <div className="max-h-56 overflow-y-auto p-1 text-xs">
                        {filteredOptions.length === 0 ? (
                            <div className="p-3 text-center text-xs text-muted-foreground">
                                {emptyText}
                            </div>
                        ) : (
                            filteredOptions.map((opt) => {
                                const isSelected = String(opt.value) === String(value);
                                return (
                                    <div
                                        key={opt.value}
                                        onClick={() => handleSelect(opt.value)}
                                        className={cn(
                                            "flex items-center justify-between px-2.5 py-2 rounded-md cursor-pointer transition-colors select-none",
                                            isSelected
                                                ? "bg-primary/10 text-primary font-semibold"
                                                : "hover:bg-muted text-foreground"
                                        )}
                                    >
                                        <div className="flex-1 min-w-0 pr-2">
                                            <div className="flex items-center gap-1.5 truncate">
                                                <span className="truncate">{opt.label}</span>
                                                {opt.badge && (
                                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground font-medium shrink-0">
                                                        {opt.badge}
                                                    </span>
                                                )}
                                            </div>
                                            {opt.subLabel && (
                                                <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                                                    {opt.subLabel}
                                                </div>
                                            )}
                                        </div>
                                        {isSelected && (
                                            <Check className="size-4 text-primary shrink-0 ml-1" />
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
