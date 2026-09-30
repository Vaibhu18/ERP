import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CornerDownLeft, Search } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { CREATE_ACTIONS, NAVIGATIONS, getVisibleChildren } from "@/config/navigation";
import Kbd from "./Kbd";

// Every page in the sidebar plus every Create action, flattened for searching
const SECTIONS = [
    {
        label: "Pages",
        entries: NAVIGATIONS.flatMap((group) =>
            group.items.flatMap((item) => {
                const children = getVisibleChildren(item);
                if (children.length) {
                    return children.map((child) => ({
                        id: child.path,
                        title: child.title,
                        context: item.title,
                        path: child.path,
                        icon: item.icon,
                    }));
                }
                return [{
                    id: item.path,
                    title: item.title,
                    context: group.hideLabel ? "" : group.label,
                    path: item.path,
                    icon: item.icon,
                }];
            }),
        ),
    },
    {
        label: "Create",
        entries: CREATE_ACTIONS.flatMap((group) =>
            group.items.map((action) => ({
                id: `create:${action.path}`,
                title: action.title,
                context: `New · ${group.label}`,
                path: action.path,
                icon: action.icon,
            })),
        ),
    },
];

/** Lives inside the dialog content, so its query resets every time the dialog closes. */
const SearchPanel = ({ onSelect }) => {
    const listId = useId();
    const listRef = useRef(null);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);

    // Matching entries per section, each tagged with its position in the flat keyboard order
    const sections = useMemo(() => {
        const q = query.trim().toLowerCase();
        const matching = SECTIONS.map((section) => ({
            ...section,
            entries: section.entries.filter(
                (entry) => !q || `${entry.title} ${entry.context}`.toLowerCase().includes(q),
            ),
        })).filter((section) => section.entries.length);

        let position = 0;
        return matching.map((section) => ({
            ...section,
            entries: section.entries.map((entry) => ({ ...entry, index: position++ })),
        }));
    }, [query]);

    const flat = useMemo(() => sections.flatMap((section) => section.entries), [sections]);
    const activeEntry = flat[activeIndex];

    useEffect(() => {
        listRef.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: "nearest" });
    }, [activeIndex]);

    const handleKeyDown = (event) => {
        if (!flat.length) return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((i) => (i + 1) % flat.length);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((i) => (i - 1 + flat.length) % flat.length);
        } else if (event.key === "Enter" && activeEntry) {
            event.preventDefault();
            onSelect(activeEntry);
        }
    };

    return (
        <>
            <div className="flex items-center gap-3 border-b border-border px-4">
                <Search className="size-4.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                <input
                    autoFocus
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setActiveIndex(0);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="Search pages and actions…"
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-activedescendant={activeEntry ? `${listId}-${activeEntry.id}` : undefined}
                    aria-label="Search pages and actions"
                    className="h-13 flex-1 bg-transparent text-[15px] text-foreground outline-hidden placeholder:text-muted-foreground"
                />
                <Kbd>Esc</Kbd>
            </div>

            <div ref={listRef} id={listId} role="listbox" className="max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
                {sections.length === 0 && (
                    <p className="px-3 py-10 text-center text-sm text-muted-foreground">
                        Nothing matches “{query.trim()}”.
                    </p>
                )}

                {sections.map((section) => (
                    <div key={section.label} role="group" aria-label={section.label} className="not-first:mt-1">
                        <div className="flex h-7 items-center px-2.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
                            {section.label}
                        </div>
                        {section.entries.map((entry) => {
                            const isActive = entry.index === activeIndex;
                            const Icon = entry.icon;
                            return (
                                <div
                                    key={entry.id}
                                    id={`${listId}-${entry.id}`}
                                    role="option"
                                    aria-selected={isActive}
                                    onMouseMove={() => setActiveIndex(entry.index)}
                                    onClick={() => onSelect(entry)}
                                    className={cn(
                                        "flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm text-foreground",
                                        isActive && "bg-accent",
                                    )}
                                >
                                    <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                                    <span className="font-medium">{entry.title}</span>
                                    {entry.context && (
                                        <span className="truncate text-[13px] text-muted-foreground">{entry.context}</span>
                                    )}
                                    {isActive && (
                                        <CornerDownLeft className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>

            <div className="flex items-center gap-4 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
                <span className="flex items-center gap-1.5"><Kbd>Enter</Kbd> to open</span>
            </div>
        </>
    );
};

/** Ctrl/⌘ K palette: jump to any page or start any Create action. */
const CommandSearch = ({ open, onOpenChange, onNavigate }) => {
    const navigate = useNavigate();

    const handleSelect = (entry) => {
        onOpenChange(false);
        navigate(entry.path);
        onNavigate?.();
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showCloseButton={false}
                className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-top-0 sm:max-w-xl"
            >
                <DialogTitle className="sr-only">Search</DialogTitle>
                <DialogDescription className="sr-only">
                    Jump to a page or start a new record.
                </DialogDescription>
                <SearchPanel onSelect={handleSelect} />
            </DialogContent>
        </Dialog>
    );
};

export default CommandSearch;
