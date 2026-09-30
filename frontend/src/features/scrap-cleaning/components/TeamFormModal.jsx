import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineCheck, HiOutlineMagnifyingGlass } from "react-icons/hi2";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FormLabel } from "@/components/form/Field";
import { cn } from "@/lib/utils";
import { errorFormatter } from "@/utils/errorFormatter";
import { employeeService } from "@/features/Employee/employee.service";
import { scrapCleaningService } from "../scrapCleaning.service";

const TeamForm = ({ team, teams, onClose, onSaved }) => {
    const teamId = team?._id;
    const [name, setName] = useState(team?.name || "");
    const [members, setMembers] = useState(() => (team?.members || []).map((m) => m._id || m));
    const [remark, setRemark] = useState(team?.remark || "");
    const [search, setSearch] = useState("");
    const [cleaners, setCleaners] = useState([]);
    const [isLoadingCleaners, setIsLoadingCleaners] = useState(true);
    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        employeeService
            .getEmployeeList()
            .then((res) => {
                if (cancelled) return;
                const list = res?.data?.data?.employees || [];
                setCleaners(list.filter((e) => e.employeeType === "Cleaner"));
            })
            .catch((err) => {
                if (cancelled) return;
                const { title, message } = errorFormatter(err);
                toast.error(title || "Could not load cleaners", { description: message });
            })
            .finally(() => !cancelled && setIsLoadingCleaners(false));
        return () => {
            cancelled = true;
        };
    }, []);

    // Which other team each cleaner already belongs to (a cleaner can be in one team only)
    const takenBy = useMemo(() => {
        const map = new Map();
        for (const t of teams) {
            if (t._id === teamId) continue;
            for (const m of t.members || []) map.set(String(m._id || m), t.name);
        }
        return map;
    }, [teams, teamId]);

    const selected = useMemo(() => new Set(members.map(String)), [members]);

    // Active cleaners, plus inactive ones already on this team so they can be removed
    const options = useMemo(() => {
        const q = search.trim().toLowerCase();
        return cleaners
            .filter((c) => c.isActive || selected.has(String(c._id)))
            .filter((c) => !q || [c.name, c.employeeCode, c.contact].some((v) => String(v || "").toLowerCase().includes(q)))
            .sort((a, b) => Number(selected.has(String(b._id))) - Number(selected.has(String(a._id))) || a.name.localeCompare(b.name));
    }, [cleaners, search, selected]);

    const toggleMember = (id) => {
        setMembers((prev) => (prev.some((m) => String(m) === String(id)) ? prev.filter((m) => String(m) !== String(id)) : [...prev, id]));
        setErrors((prev) => ({ ...prev, members: undefined }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const nextErrors = {};
        if (name.trim().length < 2) nextErrors.name = "Team name must be at least 2 characters long.";
        if (members.length === 0) nextErrors.members = "Select at least one cleaner for the team.";
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setIsSubmitting(true);
        try {
            const payload = { name: name.trim(), members, remark: remark.trim() };
            if (teamId) await scrapCleaningService.updateTeam(teamId, payload);
            else await scrapCleaningService.createTeam(payload);
            toast.success(teamId ? "Team updated" : "Team created", {
                description: `${payload.name} • ${members.length} cleaner${members.length === 1 ? "" : "s"}`,
            });
            onSaved?.();
            onClose();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Could not save team", { description: message });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-4 py-1">
            <div>
                <FormLabel required htmlFor="team-name">Team name</FormLabel>
                <Input
                    id="team-name"
                    value={name}
                    maxLength={50}
                    placeholder="e.g. Cleaning Team A"
                    onChange={(e) => {
                        setName(e.target.value);
                        setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    aria-invalid={Boolean(errors.name)}
                />
                <FieldError>{errors.name}</FieldError>
            </div>

            <div>
                <div className="flex items-center justify-between">
                    <FormLabel required>Cleaners</FormLabel>
                    <span className="mb-1.5 text-xs text-muted-foreground">{members.length} selected</span>
                </div>
                <div className={cn("overflow-hidden rounded-lg border border-input", errors.members && "border-destructive")}>
                    <div className="relative border-b border-border bg-muted/30 p-2">
                        <HiOutlineMagnifyingGlass className="pointer-events-none absolute top-1/2 left-4.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search cleaners by name, ID or contact..."
                            className="h-8 pl-8 text-xs"
                        />
                    </div>
                    <div className="max-h-56 overflow-y-auto p-1">
                        {isLoadingCleaners ? (
                            <div className="flex items-center justify-center gap-2 p-4 text-xs text-muted-foreground">
                                <CgSpinner className="size-4 animate-spin" /> Loading cleaners...
                            </div>
                        ) : options.length === 0 ? (
                            <p className="p-4 text-center text-xs text-muted-foreground">
                                {cleaners.length === 0
                                    ? "No employees of type Cleaner yet. Add them from Employees first."
                                    : "No cleaners match your search."}
                            </p>
                        ) : (
                            options.map((c) => {
                                const id = String(c._id);
                                const checked = selected.has(id);
                                const otherTeam = takenBy.get(id);
                                const disabled = Boolean(otherTeam) && !checked;
                                return (
                                    <label
                                        key={id}
                                        className={cn(
                                            "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-xs transition-colors hover:bg-muted",
                                            checked && "bg-primary/5",
                                            disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
                                        )}
                                    >
                                        <input
                                            type="checkbox"
                                            className="size-4 accent-(--primary)"
                                            checked={checked}
                                            disabled={disabled}
                                            onChange={() => toggleMember(c._id)}
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-semibold text-foreground">{c.name}</span>
                                            <span className="block truncate text-[11px] text-muted-foreground">
                                                {[c.employeeCode, c.contact].filter(Boolean).join(" • ")}
                                            </span>
                                        </span>
                                        {otherTeam && <span className="shrink-0 text-[11px] text-muted-foreground">In {otherTeam}</span>}
                                        {!c.isActive && <span className="shrink-0 text-[11px] text-rose-600 dark:text-rose-400">Inactive</span>}
                                    </label>
                                );
                            })
                        )}
                    </div>
                </div>
                {errors.members ? <FieldError>{errors.members}</FieldError> : <FieldHint>Only employees of type Cleaner are listed. A cleaner can belong to one team.</FieldHint>}
            </div>

            <div>
                <FormLabel htmlFor="team-remark">Remark</FormLabel>
                <Textarea id="team-remark" value={remark} maxLength={250} onChange={(e) => setRemark(e.target.value)} className="min-h-16" />
            </div>

            <DialogFooter className="gap-2 border-t border-border/60 pt-3">
                <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose} className="cursor-pointer px-4">
                    Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                    {isSubmitting ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineCheck className="size-4" />}
                    <span>{teamId ? "Save Changes" : "Create Team"}</span>
                </Button>
            </DialogFooter>
        </form>
    );
};

/** Create or edit a cleaning team. `team` null = create. */
export const TeamFormModal = ({ isOpen, onClose, team, teams = [], onSaved }) => (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-[95vw] border border-border bg-card sm:max-w-lg">
            <DialogHeader className="border-b border-border/80 pb-3">
                <DialogTitle className="text-base font-semibold text-foreground">
                    {team ? "Edit Cleaning Team" : "New Cleaning Team"}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    The team is paid as a whole for the scrap it cleans.
                </DialogDescription>
            </DialogHeader>
            {isOpen && <TeamForm key={team?._id || "new"} team={team} teams={teams} onClose={onClose} onSaved={onSaved} />}
        </DialogContent>
    </Dialog>
);
