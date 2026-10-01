import Account from "../models/account.model.js";
import Customer from "../models/customer.model.js";
import LedgerEntry from "../models/ledgerEntry.model.js";
import { HttpError } from "../utils/transaction.js";

/**
 * Party ledger with bill-wise settlement (see models/ledgerEntry.model.js for the conventions).
 *
 * A party's balance is one signed number: + receivable (party owes us), − payable (we owe party).
 * Customer.receivableAmount / payableAmount stay the public fields and always hold that net
 * balance split into its positive and negative part, so at most one of them is non-zero.
 */

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const DOC_LABELS = {
    OPENING: "Opening balance",
    SALE: "Sale bill",
    PURCHASE: "Purchase bill",
    RECEIPT: "Receipt",
    PAYMENT: "Payment",
};

export const shortDocNo = (id) => String(id || "").slice(-8).toUpperCase();

/** Signed net balance of a party. */
export const partyBalance = (customer) =>
    round2(Number(customer?.receivableAmount || 0) - Number(customer?.payableAmount || 0));

/** Signed change a document makes to the party balance. */
export const documentEffect = (docType, amount, paidAmount = 0) => {
    const total = round2(amount);
    const paid = round2(paidAmount);
    switch (docType) {
        case "SALE":
            return round2(total - paid);
        case "PURCHASE":
            return round2(-(total - paid));
        case "RECEIPT":
            return -total;
        case "PAYMENT":
            return total;
        default:
            throw new Error(`Unknown ledger document type: ${docType}`);
    }
};

/** Company cash / bank balance (+ money in, − money out). */
export const adjustCash = async (delta, userId, session) => {
    const amount = round2(delta);
    if (amount === 0) return;
    await Account.findOneAndUpdate(
        {},
        { $inc: { balance: amount }, $set: { updatedBy: userId } },
        { upsert: true, setDefaultsOnInsert: true, session }
    );
};

/** Moves the company-wide receivable / payable totals by a delta in one atomic update (no read-modify-save). */
export const adjustPartyTotals = async ({ receivable = 0, payable = 0 }, userId, session) => {
    const inc = {};
    if (round2(receivable) !== 0) inc.receivableAmount = round2(receivable);
    if (round2(payable) !== 0) inc.payableAmount = round2(payable);
    if (Object.keys(inc).length === 0) return;
    await Account.findOneAndUpdate(
        {},
        { $inc: inc, $set: { updatedBy: userId } },
        { upsert: true, setDefaultsOnInsert: true, session }
    );
};

/** Writes a new net balance to the party and moves the company-wide receivable / payable totals by the difference. */
const setPartyBalance = async (customer, signed, userId, session) => {
    const oldRec = Number(customer.receivableAmount || 0);
    const oldPay = Number(customer.payableAmount || 0);
    const rec = round2(Math.max(0, signed));
    const pay = round2(Math.max(0, -signed));

    customer.receivableAmount = rec;
    customer.payableAmount = pay;
    await customer.save({ session, validateModifiedOnly: true });

    const inc = {};
    if (round2(rec - oldRec) !== 0) inc.receivableAmount = round2(rec - oldRec);
    if (round2(pay - oldPay) !== 0) inc.payableAmount = round2(pay - oldPay);
    if (Object.keys(inc).length > 0) {
        await Account.findOneAndUpdate(
            {},
            { $inc: inc, $set: { updatedBy: userId } },
            { upsert: true, setDefaultsOnInsert: true, session }
        );
    }
};

/**
 * Parties created before the ledger existed (or with an opening balance) get one OPENING entry
 * for their current balance, so it takes part in bill-wise settlement like any other open item.
 * Legacy parties holding both a receivable and a payable are netted first.
 */
export const ensureOpeningEntry = async (customer, userId, session) => {
    const hasEntries = await LedgerEntry.exists({ custId: customer._id }).session(session);
    if (hasEntries) return;

    const net = partyBalance(customer);
    if (Number(customer.receivableAmount || 0) > 0 && Number(customer.payableAmount || 0) > 0) {
        await setPartyBalance(customer, net, userId, session);
    }
    if (net === 0) return;

    await LedgerEntry.create(
        [
            {
                custId: customer._id,
                date: customer.createdAt || new Date(),
                docType: "OPENING",
                docId: customer._id,
                docNo: "OPENING",
                amount: Math.abs(net),
                effect: net,
                balanceBefore: 0,
                balanceAfter: net,
                outstanding: net,
                note: "Opening / carried-forward balance",
                createdBy: userId,
            },
        ],
        { session }
    );
};

/**
 * Posts a document to the party ledger:
 *  1. applies its effect to the party balance,
 *  2. settles the oldest open entries of the opposite sign first (FIFO set-off),
 *  3. leaves the rest open on this entry (a due amount, or an advance when overpaid).
 * Returns the created entry.
 */
export const postLedgerEntry = async ({ customer, docType, docId, docNo, date, amount, paidAmount = 0, note, userId, session }) => {
    await ensureOpeningEntry(customer, userId, session);

    const effect = documentEffect(docType, amount, paidAmount);
    const before = partyBalance(customer);
    const sign = Math.sign(effect);
    let remaining = Math.abs(effect);
    const allocations = [];

    if (remaining > 0) {
        const openItems = await LedgerEntry.find({
            custId: customer._id,
            outstanding: sign > 0 ? { $lt: 0 } : { $gt: 0 },
        })
            .sort({ date: 1, createdAt: 1, _id: 1 })
            .session(session);

        for (const item of openItems) {
            if (remaining <= 0) break;
            const take = round2(Math.min(remaining, Math.abs(item.outstanding)));
            if (take <= 0) continue;
            item.outstanding = round2(item.outstanding + sign * take);
            await item.save({ session });
            remaining = round2(remaining - take);
            allocations.push({ entryId: item._id, docType: item.docType, docId: item.docId, docNo: item.docNo, amount: take });
        }
    }

    const after = round2(before + effect);
    const [entry] = await LedgerEntry.create(
        [
            {
                custId: customer._id,
                date,
                docType,
                docId,
                docNo,
                amount: round2(amount),
                paidAmount: round2(paidAmount),
                effect,
                balanceBefore: before,
                balanceAfter: after,
                outstanding: round2(sign * remaining),
                allocations,
                note: note || "",
                createdBy: userId,
            },
        ],
        { session }
    );

    await setPartyBalance(customer, after, userId, session);
    return entry;
};

/** Entries that settled against the given entries, grouped by entry id: Map<entryId, [{docType, docNo, date}]> */
export const findSettlingEntries = async (entryIds, session) => {
    const ids = entryIds.filter(Boolean);
    const map = new Map();
    if (ids.length === 0) return map;

    const dependents = await LedgerEntry.find({ "allocations.entryId": { $in: ids } })
        .select("docType docId docNo date allocations")
        .session(session)
        .lean();

    const wanted = new Set(ids.map(String));
    for (const dep of dependents) {
        for (const alloc of dep.allocations) {
            const key = String(alloc.entryId);
            if (!wanted.has(key)) continue;
            if (!map.has(key)) map.set(key, []);
            map.get(key).push({ docType: dep.docType, docId: dep.docId, docNo: dep.docNo, date: dep.date, amount: alloc.amount });
        }
    }
    return map;
};

const describe = (dep) => {
    const date = dep.date ? new Date(dep.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";
    return `${DOC_LABELS[dep.docType] || dep.docType} ${dep.docNo}${date ? ` (${date})` : ""}`;
};

/** Throws 409 BILL_SETTLED when a later document has settled against this entry. */
export const assertNotSettled = async (entryId, label, session) => {
    const deps = (await findSettlingEntries([entryId], session)).get(String(entryId)) || [];
    if (deps.length > 0) {
        const list = deps.map(describe).join(", ");
        throw new HttpError(
            409,
            "BILL_SETTLED",
            `This ${label} is already settled against ${list}. Edit or delete ${deps.length > 1 ? "those entries" : "that entry"} first.`,
            deps
        );
    }
};

/**
 * Undoes a posted entry: re-opens what it settled, removes it and restores the party balance.
 * Refuses (BILL_SETTLED) when a later entry depends on it.
 */
export const reverseLedgerEntry = async (entryId, { label = "entry", userId, session }) => {
    const entry = await LedgerEntry.findById(entryId).session(session);
    if (!entry) return null;

    await assertNotSettled(entry._id, label, session);

    const sign = Math.sign(entry.effect);
    for (const alloc of entry.allocations) {
        const target = await LedgerEntry.findById(alloc.entryId).session(session);
        if (target) {
            target.outstanding = round2(target.outstanding - sign * alloc.amount);
            await target.save({ session });
        }
    }

    await LedgerEntry.deleteOne({ _id: entry._id }).session(session);

    const customer = await Customer.findById(entry.custId).session(session);
    if (customer) {
        await setPartyBalance(customer, round2(partyBalance(customer) - entry.effect), userId, session);
    }
    return entry;
};

/** True when the party already has ledger history (legacy documents are then frozen). */
export const partyHasLedger = async (custId, session) => Boolean(await LedgerEntry.exists({ custId }).session(session));

/**
 * Payment position of a bill for lists, invoices and PDFs.
 * kind: "SALE" (party owes us) or "PURCHASE" (we owe party).
 */
export const summarizeBill = (bill, entry, settledBy = [], kind) => {
    const total = round2(bill.totalAmount);

    if (!entry) {
        // Recorded before bill-wise settlement: only the paid flag is known
        return {
            total,
            paidNow: bill.isPaid ? total : 0,
            adjusted: 0,
            settledLater: 0,
            due: bill.isPaid ? 0 : total,
            advance: 0,
            status: bill.isPaid ? "PAID" : "UNPAID",
            balanceBefore: null,
            balanceAfter: null,
            isLegacy: true,
            settledBy: [],
        };
    }

    const dir = kind === "SALE" ? 1 : -1;
    const billOpen = round2(dir * entry.effect); // total − paid on the bill (negative when overpaid)
    const remaining = round2(dir * entry.outstanding); // still due (> 0) or unused advance (< 0)
    const adjusted = round2(entry.allocations.reduce((sum, a) => sum + a.amount, 0));
    const due = round2(Math.max(0, remaining));
    const advance = round2(Math.max(0, -remaining));
    const settledLater = round2(Math.max(0, billOpen) - due - (billOpen > 0 ? adjusted : 0));

    let status = "PARTIAL";
    if (due === 0) status = "PAID";
    else if (due >= total) status = "UNPAID";

    return {
        total,
        paidNow: round2(entry.paidAmount),
        adjusted: billOpen > 0 ? adjusted : 0,
        settledLater: Math.max(0, settledLater),
        due,
        advance,
        status,
        balanceBefore: entry.balanceBefore,
        balanceAfter: entry.balanceAfter,
        isLegacy: false,
        settledBy,
    };
};
