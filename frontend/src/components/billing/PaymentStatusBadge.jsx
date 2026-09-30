import { HiOutlineLockClosed } from "react-icons/hi2";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import { BILL_STATUS, lockMessage } from "@/utils/partyLedger";

/**
 * Bill payment state for tables: Paid / Partially paid / Unpaid, the amount still due (or the
 * advance left over), and a lock icon when a later bill or payment has settled against it.
 */
const PaymentStatusBadge = ({ payment, lock, className }) => {
    if (!payment) return null;
    const status = BILL_STATUS[payment.status] || BILL_STATUS.UNPAID;
    const settled = lock?.reason === "SETTLED";
    const sub = payment.due > 0 ? `Due ${formatINR(payment.due)}` : payment.advance > 0 ? `Advance ${formatINR(payment.advance)}` : "";

    return (
        <div className={cn("flex h-full flex-col items-center justify-center gap-0.5 leading-none", className)}>
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ring-1", status.className)}>
                {settled && <HiOutlineLockClosed className="size-3" title={lockMessage(lock)} />}
                {status.label}
            </span>
            {sub && <span className="text-[10.5px] text-muted-foreground tabular-nums">{sub}</span>}
        </div>
    );
};

export default PaymentStatusBadge;
