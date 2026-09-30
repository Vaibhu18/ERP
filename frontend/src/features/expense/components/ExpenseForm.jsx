import { useMemo } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineArrowLeft, HiOutlineCheck, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormActions, FormHeader, FormSection } from "@/components/form/FormLayout";
import { FieldError, FieldHint, FormLabel } from "@/components/form/Field";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import { formatDateToISO } from "@/utils/dateUtils";
import { errorFormatter } from "@/utils/errorFormatter";
import { expenseSchema } from "@/validations/expense.schema";
import { EXPENSE_CATEGORIES } from "@/validations/constants";
import { expenseService } from "../expense.service";

const DEFAULT_ITEM = { description: "", quantity: 1, rate: "", cgst: 9, sgst: 9 };

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const emptyForm = () => ({
    date: formatDateToISO(new Date()),
    category: "",
    paidTo: "",
    billNo: "",
    billType: "Normal",
    items: [{ ...DEFAULT_ITEM }],
    paymentMode: "Cash",
    remark: "",
});

const expenseToForm = (expense) => ({
    date: formatDateToISO(new Date(expense.date)),
    category: expense.category || "",
    paidTo: expense.paidTo || "",
    billNo: expense.billNo || "",
    billType: expense.billType || "Normal",
    items: (expense.items || []).map((item) => ({
        description: item.description || "",
        quantity: Number(item.quantity || 0),
        rate: Number(item.rate || 0),
        cgst: Number(item.cgst ?? 9),
        sgst: Number(item.sgst ?? 9),
    })),
    paymentMode: expense.paymentMode || "Cash",
    remark: expense.remark || "",
});

/** Line totals exactly as the server computes them (taxes only on GST bills). */
const computeLine = (item, isGst) => {
    const subTotal = round2(Number(item?.quantity || 0) * Number(item?.rate || 0));
    const cgstAmount = isGst ? round2((subTotal * (Number(item?.cgst) || 0)) / 100) : 0;
    const sgstAmount = isGst ? round2((subTotal * (Number(item?.sgst) || 0)) / 100) : 0;
    return { subTotal, cgstAmount, sgstAmount, total: round2(subTotal + cgstAmount + sgstAmount) };
};

const ExpenseForm = ({ expense, onCancel, onSuccess }) => {
    const isEditMode = Boolean(expense?._id);

    const {
        control,
        register,
        handleSubmit,
        reset,
        clearErrors,
        formState: { errors, isSubmitting },
    } = useForm({
        resolver: zodResolver(expenseSchema),
        defaultValues: isEditMode ? expenseToForm(expense) : emptyForm(),
    });

    const { fields, append, remove } = useFieldArray({ control, name: "items" });
    const watchedItems = useWatch({ control, name: "items" });
    const watchedBillType = useWatch({ control, name: "billType" });
    const isGst = watchedBillType === "GST";

    const totals = useMemo(() => {
        const sum = { subTotal: 0, cgstAmount: 0, sgstAmount: 0, total: 0 };
        for (const item of watchedItems || []) {
            const line = computeLine(item, isGst);
            sum.subTotal += line.subTotal;
            sum.cgstAmount += line.cgstAmount;
            sum.sgstAmount += line.sgstAmount;
            sum.total += line.total;
        }
        return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, round2(v)]));
    }, [watchedItems, isGst]);

    const onSubmit = async (values) => {
        const payload = {
            ...values,
            paidTo: values.paidTo?.trim() || "",
            billNo: values.billNo?.trim() || "",
            remark: values.remark?.trim() || "",
            items: values.items.map((item) => ({
                description: item.description.trim(),
                quantity: Number(item.quantity),
                rate: Number(item.rate),
                cgst: values.billType === "GST" ? Number(item.cgst || 0) : 0,
                sgst: values.billType === "GST" ? Number(item.sgst || 0) : 0,
            })),
        };
        try {
            const res = isEditMode
                ? await expenseService.updateExpense(expense._id, payload)
                : await expenseService.addExpense(payload);
            const saved = res?.data?.data?.expense;
            toast.success(isEditMode ? "Expense updated" : `Expense ${saved?.expenseNo || ""} recorded`, {
                description: `${formatINR(saved?.totalAmount ?? totals.total)} debited from the account for ${payload.category}.`,
            });
            onSuccess?.();
        } catch (err) {
            const { title, message } = errorFormatter(err);
            toast.error(title || "Could not save expense", { description: message });
        }
    };

    const handleReset = () => {
        reset(isEditMode ? expenseToForm(expense) : emptyForm());
        clearErrors();
    };

    const itemsError = errors.items?.message || errors.items?.root?.message;

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pb-8" noValidate>
            <FormHeader
                title={isEditMode ? "Edit Expense" : "Add Expense"}
                badge={
                    isEditMode && (
                        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">{expense.expenseNo}</span>
                    )
                }
                description={
                    isEditMode
                        ? "Changes adjust the account balance and the linked transaction (allowed within 2 days of creation)."
                        : "Record money spent. The total is debited from the account and added to Transactions."
                }
                actions={
                    <Button type="button" variant="outline" size="sm" onClick={onCancel} className="cursor-pointer">
                        <HiOutlineArrowLeft className="size-3.5" />
                        <span>Cancel & Back</span>
                    </Button>
                }
            />

            <FormSection title="Expense Details">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                    <div>
                        <FormLabel required>Expense Date</FormLabel>
                        <Input type="date" {...register("date")} max={formatDateToISO(new Date())} className="h-9 text-xs" />
                        <FieldError>{errors.date?.message}</FieldError>
                    </div>

                    <div>
                        <FormLabel required>Category</FormLabel>
                        <Controller
                            control={control}
                            name="category"
                            render={({ field }) => (
                                <Select value={field.value || ""} onValueChange={field.onChange}>
                                    <SelectTrigger className={cn("h-9 text-xs", errors.category && "border-destructive")}>
                                        <SelectValue placeholder="Select category" />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-64">
                                        {EXPENSE_CATEGORIES.map((c) => (
                                            <SelectItem key={c} value={c} className="cursor-pointer py-1.5 text-xs">
                                                {c}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        <FieldError>{errors.category?.message}</FieldError>
                    </div>

                    <div>
                        <FormLabel required>Bill Type</FormLabel>
                        <Controller
                            control={control}
                            name="billType"
                            render={({ field }) => (
                                <Select value={field.value || "Normal"} onValueChange={field.onChange}>
                                    <SelectTrigger className="h-9 text-xs font-semibold">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Normal" className="cursor-pointer py-1.5 text-xs font-medium">
                                            Normal (Non-GST)
                                        </SelectItem>
                                        <SelectItem value="GST" className="cursor-pointer py-1.5 text-xs font-bold text-purple-600">
                                            GST Bill (CGST + SGST)
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                        />
                    </div>

                    <div className="sm:col-span-1 lg:col-span-2">
                        <FormLabel>Paid To (Optional)</FormLabel>
                        <Input {...register("paidTo")} maxLength={100} placeholder="e.g. MSEB, HP Petrol Pump, Landlord name" className="h-9 text-xs" />
                        <FieldError>{errors.paidTo?.message}</FieldError>
                    </div>

                    <div>
                        <FormLabel>Bill / Receipt No. (Optional)</FormLabel>
                        <Input {...register("billNo")} maxLength={50} placeholder="e.g. INV-2045" className="h-9 text-xs" />
                        <FieldError>{errors.billNo?.message}</FieldError>
                    </div>
                </div>
            </FormSection>

            <FormSection
                title={`Expense Items · ${fields.length} ${fields.length === 1 ? "Item" : "Items"}`}
                description="What the money was spent on. Amounts calculate automatically."
            >
                <div className="space-y-3">
                    {fields.map((fieldItem, index) => {
                        const line = computeLine(watchedItems?.[index], isGst);
                        const itemError = errors.items?.[index];
                        return (
                            <div key={fieldItem.id} className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5 transition-colors hover:border-border sm:p-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary sm:size-6 sm:text-xs">
                                            {index + 1}
                                        </span>
                                        <span className="text-xs font-bold text-foreground">Item #{index + 1}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center gap-1.5 text-right">
                                            {isGst && (
                                                <span className="hidden text-[10px] text-muted-foreground sm:inline">(Sub: {formatINR(line.subTotal)})</span>
                                            )}
                                            <span className="text-xs font-black text-primary sm:text-sm">{formatINR(line.total)}</span>
                                        </div>
                                        {fields.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => remove(index)}
                                                title="Remove item"
                                                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-rose-500 transition-colors hover:bg-rose-500/10 hover:text-rose-600"
                                            >
                                                <HiOutlineTrash className="size-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 items-start gap-3 lg:grid-cols-12">
                                    <div className={cn("col-span-2", isGst ? "lg:col-span-4" : "lg:col-span-6")}>
                                        <FormLabel required>For What</FormLabel>
                                        <Input
                                            {...register(`items.${index}.description`)}
                                            placeholder="e.g. Petrol for tempo, September light bill"
                                            className={cn("h-9 text-xs font-medium", itemError?.description && "border-destructive")}
                                        />
                                        <FieldError>{itemError?.description?.message}</FieldError>
                                    </div>

                                    <div className={cn("col-span-1", isGst ? "lg:col-span-2" : "lg:col-span-3")}>
                                        <FormLabel required>Quantity</FormLabel>
                                        <Input
                                            type="text"
                                            inputMode="decimal"
                                            {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                                            placeholder="1"
                                            className={cn("h-9 text-xs font-semibold", itemError?.quantity && "border-destructive")}
                                        />
                                        <FieldError>{itemError?.quantity?.message}</FieldError>
                                    </div>

                                    <div className={cn("col-span-1", isGst ? "lg:col-span-2" : "lg:col-span-3")}>
                                        <FormLabel required>Rate (₹)</FormLabel>
                                        <div className="relative">
                                            <span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-semibold text-muted-foreground">₹</span>
                                            <Input
                                                type="text"
                                                inputMode="decimal"
                                                {...register(`items.${index}.rate`, { valueAsNumber: true })}
                                                placeholder="0.00"
                                                className={cn("h-9 pl-6 text-xs font-semibold", itemError?.rate && "border-destructive")}
                                            />
                                        </div>
                                        <FieldError>{itemError?.rate?.message}</FieldError>
                                    </div>

                                    {isGst && (
                                        <>
                                            <div className="col-span-1 lg:col-span-2">
                                                <FormLabel>CGST (%)</FormLabel>
                                                <Input
                                                    type="text"
                                                    inputMode="decimal"
                                                    {...register(`items.${index}.cgst`, { valueAsNumber: true })}
                                                    placeholder="0"
                                                    className={cn("h-9 text-xs font-semibold", itemError?.cgst && "border-destructive")}
                                                />
                                                <FieldHint className="mt-1">{formatINR(line.cgstAmount)}</FieldHint>
                                                <FieldError>{itemError?.cgst?.message}</FieldError>
                                            </div>
                                            <div className="col-span-1 lg:col-span-2">
                                                <FormLabel>SGST (%)</FormLabel>
                                                <Input
                                                    type="text"
                                                    inputMode="decimal"
                                                    {...register(`items.${index}.sgst`, { valueAsNumber: true })}
                                                    placeholder="0"
                                                    className={cn("h-9 text-xs font-semibold", itemError?.sgst && "border-destructive")}
                                                />
                                                <FieldHint className="mt-1">{formatINR(line.sgstAmount)}</FieldHint>
                                                <FieldError>{itemError?.sgst?.message}</FieldError>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <FieldError>{itemsError}</FieldError>

                <div className="flex flex-col items-stretch justify-between gap-2.5 pt-1 sm:flex-row sm:items-center">
                    <p className="text-center text-[11px] text-muted-foreground sm:text-left">
                        {fields.length} {fields.length === 1 ? "item" : "items"} added
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append({ ...DEFAULT_ITEM })}
                        className="h-9 w-full cursor-pointer justify-center gap-1.5 border-dashed text-xs font-semibold hover:border-primary/40 hover:bg-primary/5 sm:w-auto"
                    >
                        <HiOutlinePlus className="size-3.5 text-primary" />
                        <span>Add Item</span>
                    </Button>
                </div>
            </FormSection>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <FormSection title="Payment & Notes">
                    <div className="space-y-4">
                        <div>
                            <FormLabel required>Payment Mode</FormLabel>
                            <Controller
                                control={control}
                                name="paymentMode"
                                render={({ field }) => (
                                    <Select value={field.value || "Cash"} onValueChange={field.onChange}>
                                        <SelectTrigger className="h-9 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Cash" className="text-xs">Cash</SelectItem>
                                            <SelectItem value="Online" className="text-xs">Online / UPI / NEFT</SelectItem>
                                            <SelectItem value="Cheque" className="text-xs">Cheque</SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            />
                            <FieldError>{errors.paymentMode?.message}</FieldError>
                        </div>
                        <div>
                            <FormLabel>Remark / Notes (Optional)</FormLabel>
                            <Input {...register("remark")} maxLength={250} placeholder="e.g. Vehicle number, meter reading, month" className="h-9 text-xs" />
                            <FieldError>{errors.remark?.message}</FieldError>
                        </div>
                    </div>
                </FormSection>

                <FormSection title="Expense Summary">
                    <div className="space-y-2 rounded-xl border border-border/60 bg-muted/30 p-3 text-xs sm:p-3.5">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span>Item Subtotal:</span>
                            <span className="font-semibold text-foreground">{formatINR(totals.subTotal)}</span>
                        </div>
                        {isGst && (
                            <>
                                <div className="flex items-center justify-between text-muted-foreground">
                                    <span>CGST Total:</span>
                                    <span className="font-semibold text-purple-600 dark:text-purple-400">+{formatINR(totals.cgstAmount)}</span>
                                </div>
                                <div className="flex items-center justify-between text-muted-foreground">
                                    <span>SGST Total:</span>
                                    <span className="font-semibold text-purple-600 dark:text-purple-400">+{formatINR(totals.sgstAmount)}</span>
                                </div>
                            </>
                        )}
                        <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-black text-foreground">
                            <span>Total Expense:</span>
                            <span className="text-base text-rose-600 sm:text-lg dark:text-rose-400">{formatINR(totals.total)}</span>
                        </div>
                        <p className="pt-1 text-[11px] text-muted-foreground">Debited from the account as a Debit transaction.</p>
                    </div>
                </FormSection>
            </div>

            <FormActions className="rounded-xl border border-border bg-card px-5 py-3.5 shadow-2xs sm:px-6">
                <Button type="button" variant="outline" onClick={handleReset} disabled={isSubmitting} className="cursor-pointer px-4">
                    Reset
                </Button>
                <Button type="submit" disabled={isSubmitting} className="cursor-pointer px-4">
                    {isSubmitting ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineCheck className="size-4" />}
                    <span>{isSubmitting ? "Saving..." : isEditMode ? "Update Expense" : "Confirm & Save Expense"}</span>
                </Button>
            </FormActions>
        </form>
    );
};

export default ExpenseForm;
