import { useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineCheck } from "react-icons/hi2";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FieldError, FormLabel } from "@/components/form/Field";
import { formatINR } from "@/utils/format";
import { errorFormatter } from "@/utils/errorFormatter";
import { scrapCleaningService } from "../scrapCleaning.service";
import { formatKg, round2, toDateInput, todayISO } from "../utils";

const WorkEntryForm = ({ entry, teams, defaultTeamId, onClose, onSaved }) => {
  const entryId = entry?._id;
  const [teamId, setTeamId] = useState(
    entry?.teamId?._id || entry?.teamId || defaultTeamId || "",
  );
  const [date, setDate] = useState(
    entry ? toDateInput(entry.date) : todayISO(),
  );
  const [weight, setWeight] = useState(entry?.weight ?? "");
  const [rate, setRate] = useState(entry?.rate ?? "");
  const [remark, setRemark] = useState(entry?.remark || "");
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Active teams, plus this entry's team if it has been deactivated since
  const teamOptions = teams.filter((t) => t.isActive || t._id === teamId);
  const total = round2(Number(weight || 0) * Number(rate || 0));

  const clearError = (field) =>
    setErrors((prev) => ({ ...prev, [field]: undefined }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!teamId) nextErrors.teamId = "Select a cleaning team.";
    if (!date) nextErrors.date = "Date is required.";
    else if (date > todayISO())
      nextErrors.date = "Date cannot be in the future.";
    if (!(Number(weight) > 0))
      nextErrors.weight = "Enter the cleaned weight in kg.";
    else if (!/^\d+(\.\d{1,3})?$/.test(String(weight)))
      nextErrors.weight = "Weight can have at most 3 decimal places.";
    if (!(Number(rate) > 0)) nextErrors.rate = "Enter the rate per kg.";
    else if (!/^\d+(\.\d{1,2})?$/.test(String(rate)))
      nextErrors.rate = "Rate can have at most 2 decimal places.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const payload = {
        teamId,
        date,
        weight: Number(weight),
        rate: Number(rate),
        remark: remark.trim(),
      };
      if (entryId) await scrapCleaningService.updateEntry(entryId, payload);
      else await scrapCleaningService.addEntry(payload);
      const teamName = teams.find((t) => t._id === teamId)?.name || "team";
      toast.success(entryId ? "Entry updated" : "Entry added", {
        description: `${formatKg(weight)} × ${formatINR(rate)} = ${formatINR(total)} payable to ${teamName}.`,
      });
      onSaved?.();
      onClose();
    } catch (err) {
      const { title, message } = errorFormatter(err);
      toast.error(title || "Could not save entry", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3.5 py-1">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <FormLabel required>Cleaning team</FormLabel>
          <Select
            value={teamId}
            onValueChange={(v) => {
              setTeamId(v);
              clearError("teamId");
            }}
          >
            <SelectTrigger
              className="w-full"
              aria-invalid={Boolean(errors.teamId)}
            >
              <SelectValue placeholder="Select team" />
            </SelectTrigger>
            <SelectContent>
              {teamOptions.map((t) => (
                <SelectItem key={t._id} value={t._id} className="text-xs">
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError>{errors.teamId}</FieldError>
        </div>
        <div>
          <FormLabel required htmlFor="entry-date">
            Date
          </FormLabel>
          <Input
            id="entry-date"
            type="date"
            value={date}
            max={todayISO()}
            onChange={(e) => {
              setDate(e.target.value);
              clearError("date");
            }}
            aria-invalid={Boolean(errors.date)}
          />
          <FieldError>{errors.date}</FieldError>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FormLabel required htmlFor="entry-weight">
            Cleaned weight (kg)
          </FormLabel>
          <Input
            id="entry-weight"
            type="text"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="e.g. 100"
            value={weight}
            onChange={(e) => {
              setWeight(e.target.value);
              clearError("weight");
            }}
            aria-invalid={Boolean(errors.weight)}
          />
          <FieldError>{errors.weight}</FieldError>
        </div>
        <div>
          <FormLabel required htmlFor="entry-rate">
            Rate per kg (₹)
          </FormLabel>
          <Input
            id="entry-rate"
            type="text"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="e.g. 35"
            value={rate}
            onChange={(e) => {
              setRate(e.target.value);
              clearError("rate");
            }}
            aria-invalid={Boolean(errors.rate)}
          />
          <FieldError>{errors.rate}</FieldError>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
        <div>
          <span className="block text-[10px] font-bold tracking-wider text-amber-800 uppercase dark:text-amber-300">
            Payable to team
          </span>
          <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
            {formatKg(weight)} × {formatINR(rate)}
          </span>
        </div>
        <span className="text-lg font-black text-amber-700 tabular-nums dark:text-amber-400">
          {formatINR(total)}
        </span>
      </div>

      <div>
        <FormLabel htmlFor="entry-remark">Remark</FormLabel>
        <Textarea
          id="entry-remark"
          value={remark}
          maxLength={250}
          placeholder="Material, batch or any note"
          onChange={(e) => setRemark(e.target.value)}
          className="min-h-16"
        />
      </div>

      <DialogFooter className="gap-2 border-t border-border/60 pt-3">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onClose}
          className="cursor-pointer px-4"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="cursor-pointer px-4"
        >
          {isSubmitting ? (
            <CgSpinner className="size-4 animate-spin" />
          ) : (
            <HiOutlineCheck className="size-4" />
          )}
          <span>{entryId ? "Save Changes" : "Add Entry"}</span>
        </Button>
      </DialogFooter>
    </form>
  );
};

/** Record (or edit) cleaned scrap returned by a team. `entry` null = new entry. */
export const WorkEntryModal = ({
  isOpen,
  onClose,
  entry,
  teams = [],
  defaultTeamId,
  onSaved,
}) => (
  <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="w-[95vw] border border-border bg-card sm:max-w-md">
      <DialogHeader className="border-b border-border/80 pb-3">
        <DialogTitle className="text-base font-semibold text-foreground">
          {entry ? "Edit Cleaning Entry" : "Add Cleaning Entry"}
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          Cleaned material returned by the team. Weight × rate is added to what
          the team is owed.
        </DialogDescription>
      </DialogHeader>
      {isOpen && (
        <WorkEntryForm
          key={entry?._id || "new"}
          entry={entry}
          teams={teams}
          defaultTeamId={defaultTeamId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </DialogContent>
  </Dialog>
);
