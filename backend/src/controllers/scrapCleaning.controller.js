import mongoose from "mongoose";
import CleaningPayment from "../models/cleaningPayment.model.js";
import CleaningTeam from "../models/cleaningTeam.model.js";
import Employee from "../models/employee.model.js";
import ScrapCleaning from "../models/scrapCleaning.model.js";
import Transaction from "../models/transaction.model.js";
import { errorResponse, successResponse } from "../utils/response.js";
import { istMonthString, normalizeToUtcMidnight } from "../utils/date.js";
import { HttpError, withTransaction } from "../utils/transaction.js";
import { adjustCash, round2 } from "../services/ledger.service.js";
import { assertCanModify, sendError } from "../services/bill.service.js";
import { queueVoucherEmail, queueVoucherEmailFrom, snapshotVoucher } from "../services/email.service.js";

/**
 * Scrap cleaning is done by teams of Cleaner employees and paid per team, not per person:
 *
 *   work entry  weight (kg) × rate = amount the company owes the team
 *   payment     cash paid to the team (debits the account, adds a Debit cash-book line)
 *
 * Team balance = Σ work − Σ payments. Positive = payable to the team; negative = advance
 * (paid ahead of work), which the next work entries absorb.
 */

const MEMBER_FIELDS = "name employeeCode contact employeeType isActive isDelete";

const toObjectId = (id) => new mongoose.Types.ObjectId(String(id));

const resolveMonth = (month) => {
    const target = month || istMonthString();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(target)) {
        throw new HttpError(400, "INVALID_MONTH", "Month must follow the YYYY-MM format.");
    }
    const [year, mon] = target.split("-").map(Number);
    return {
        month: target,
        start: new Date(Date.UTC(year, mon - 1, 1)),
        end: new Date(Date.UTC(year, mon, 0, 23, 59, 59, 999)),
    };
};

/** Work, weight and payments per team for entries matching `match`: Map(teamId → totals). */
const teamTotals = async (match = {}) => {
    const [work, paid] = await Promise.all([
        ScrapCleaning.aggregate([
            { $match: match },
            { $group: { _id: "$teamId", workAmount: { $sum: "$totalAmount" }, weight: { $sum: "$weight" }, entries: { $sum: 1 } } },
        ]),
        CleaningPayment.aggregate([
            { $match: match },
            { $group: { _id: "$teamId", paidAmount: { $sum: "$amount" }, payments: { $sum: 1 } } },
        ]),
    ]);

    const totals = new Map();
    const get = (id) => {
        const key = String(id);
        if (!totals.has(key)) totals.set(key, { workAmount: 0, weight: 0, entries: 0, paidAmount: 0, payments: 0 });
        return totals.get(key);
    };
    for (const w of work) Object.assign(get(w._id), { workAmount: w.workAmount, weight: w.weight, entries: w.entries });
    for (const p of paid) Object.assign(get(p._id), { paidAmount: p.paidAmount, payments: p.payments });
    for (const t of totals.values()) {
        t.workAmount = round2(t.workAmount);
        t.paidAmount = round2(t.paidAmount);
        t.weight = Math.round(t.weight * 1000) / 1000;
        t.balance = round2(t.workAmount - t.paidAmount);
    }
    return totals;
};

const EMPTY_TOTALS = { workAmount: 0, weight: 0, entries: 0, paidAmount: 0, payments: 0, balance: 0 };

const findActiveTeam = async (teamId, session = null) => {
    const team = await CleaningTeam.findOne({ _id: teamId, isDelete: false }).session(session);
    if (!team) throw new HttpError(404, "TEAM_NOT_FOUND", "Cleaning team not found.");
    if (!team.isActive) throw new HttpError(400, "TEAM_INACTIVE", `Cleaning team "${team.name}" is inactive. Activate it first.`);
    return team;
};

/** Members must be active Cleaner employees who are not already in another team. */
const assertValidMembers = async (memberIds, excludeTeamId = null) => {
    const employees = await Employee.find({ _id: { $in: memberIds }, isDelete: false }).select(MEMBER_FIELDS).lean();
    const byId = new Map(employees.map((e) => [String(e._id), e]));

    for (const id of memberIds) {
        const emp = byId.get(String(id));
        if (!emp) throw new HttpError(404, "EMPLOYEE_NOT_FOUND", "One of the selected cleaners no longer exists.");
        if (emp.employeeType !== "Cleaner") {
            throw new HttpError(400, "NOT_A_CLEANER", `${emp.name} is not a Cleaner. Only Cleaner employees can join a cleaning team.`);
        }
        if (!emp.isActive) throw new HttpError(400, "EMPLOYEE_INACTIVE", `${emp.name} is inactive.`);
    }

    const clash = await CleaningTeam.findOne({
        _id: { $ne: excludeTeamId },
        isDelete: false,
        members: { $in: memberIds },
    })
        .select("name members")
        .lean();
    if (clash) {
        const taken = memberIds.find((id) => clash.members.some((m) => String(m) === String(id)));
        const name = byId.get(String(taken))?.name || "A selected cleaner";
        throw new HttpError(409, "ALREADY_IN_TEAM", `${name} is already a member of team "${clash.name}".`);
    }
};

const assertUniqueName = async (name, excludeTeamId = null) => {
    const existing = await CleaningTeam.findOne({ _id: { $ne: excludeTeamId }, name, isDelete: false })
        .collation({ locale: "en", strength: 2 })
        .lean();
    if (existing) throw new HttpError(409, "ALREADY_EXISTS", `A cleaning team named "${existing.name}" already exists.`);
};

const populateTeam = (query) => query.populate("members", MEMBER_FIELDS).populate("createdBy", "name email");

// ============================== Teams ==============================

export const getTeams = async (req, res) => {
    try {
        const teams = await populateTeam(CleaningTeam.find({ isDelete: false }).sort({ isActive: -1, name: 1 })).lean();
        const totals = await teamTotals();
        const withTotals = teams.map((team) => ({ ...team, ...(totals.get(String(team._id)) || EMPTY_TOTALS) }));
        return successResponse(res, 200, "Cleaning teams fetched successfully.", { teams: withTotals });
    } catch (error) {
        return sendError(res, error, "Get Cleaning Teams");
    }
};

export const createTeam = async (req, res) => {
    const userId = req.user?._id || req.userId;
    try {
        const { name, members, remark } = req.body;
        await assertUniqueName(name);
        await assertValidMembers(members);

        const team = await CleaningTeam.create({ name, members, remark: remark || "", createdBy: userId });
        const populated = await populateTeam(CleaningTeam.findById(team._id)).lean();
        return successResponse(res, 201, "Cleaning team created successfully.", { team: { ...populated, ...EMPTY_TOTALS } });
    } catch (error) {
        return sendError(res, error, "Create Cleaning Team");
    }
};

export const updateTeam = async (req, res) => {
    const { teamId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(teamId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid cleaning team ID provided.");
    }
    try {
        const team = await CleaningTeam.findOne({ _id: teamId, isDelete: false });
        if (!team) throw new HttpError(404, "TEAM_NOT_FOUND", "Cleaning team not found.");

        const { name, members, remark } = req.body;
        await assertUniqueName(name, team._id);

        // Existing members may stay even if they were deactivated since; only new ones are checked
        const current = new Set(team.members.map(String));
        const added = members.filter((id) => !current.has(String(id)));
        if (added.length > 0) await assertValidMembers(added, team._id);

        team.name = name;
        team.members = members;
        if (remark !== undefined) team.remark = remark;
        await team.save();

        const populated = await populateTeam(CleaningTeam.findById(team._id)).lean();
        const totals = (await teamTotals({ teamId: team._id })).get(String(team._id)) || EMPTY_TOTALS;
        return successResponse(res, 200, "Cleaning team updated successfully.", { team: { ...populated, ...totals } });
    } catch (error) {
        return sendError(res, error, "Update Cleaning Team");
    }
};

export const changeTeamStatus = async (req, res) => {
    const { teamId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(teamId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid cleaning team ID provided.");
    }
    try {
        const team = await CleaningTeam.findOne({ _id: teamId, isDelete: false });
        if (!team) throw new HttpError(404, "TEAM_NOT_FOUND", "Cleaning team not found.");

        team.isActive = !team.isActive;
        await team.save();
        return successResponse(res, 200, `Cleaning team ${team.isActive ? "activated" : "deactivated"} successfully.`, {
            team: { _id: team._id, isActive: team.isActive },
        });
    } catch (error) {
        return sendError(res, error, "Change Cleaning Team Status");
    }
};

export const deleteTeam = async (req, res) => {
    const { teamId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(teamId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid cleaning team ID provided.");
    }
    try {
        const team = await CleaningTeam.findOne({ _id: teamId, isDelete: false });
        if (!team) throw new HttpError(404, "TEAM_NOT_FOUND", "Cleaning team not found.");

        const [hasWork, hasPayments] = await Promise.all([
            ScrapCleaning.exists({ teamId: team._id }),
            CleaningPayment.exists({ teamId: team._id }),
        ]);
        if (hasWork || hasPayments) {
            throw new HttpError(
                409,
                "TEAM_IN_USE",
                "This team has work entries or payments, so it cannot be deleted. Deactivate it instead."
            );
        }

        team.isDelete = true;
        team.isActive = false;
        team.members = [];
        await team.save();
        return successResponse(res, 200, "Cleaning team deleted successfully.");
    } catch (error) {
        return sendError(res, error, "Delete Cleaning Team");
    }
};

// ============================== Monthly ledger ==============================

/**
 * Work entries and payments of a month (optionally for one team) with the balance carried
 * in from earlier months: closing = opening + work − paid.
 */
export const getLedger = async (req, res) => {
    try {
        const { month, start, end } = resolveMonth(req.query.month);
        const { teamId } = req.query;

        const filter = {};
        if (teamId) {
            if (!mongoose.Types.ObjectId.isValid(teamId)) throw new HttpError(400, "INVALID_ID", "Invalid cleaning team ID provided.");
            filter.teamId = toObjectId(teamId);
        }

        const [entries, payments, before] = await Promise.all([
            ScrapCleaning.find({ ...filter, date: { $gte: start, $lte: end } })
                .populate("teamId", "name")
                .populate("createdBy", "name email")
                .sort({ date: -1, createdAt: -1 })
                .lean(),
            CleaningPayment.find({ ...filter, date: { $gte: start, $lte: end } })
                .populate("teamId", "name")
                .populate("receivedBy", "name employeeCode contact")
                .populate("createdBy", "name email")
                .sort({ date: -1, createdAt: -1 })
                .lean(),
            teamTotals({ ...filter, date: { $lt: start } }),
        ]);

        const opening = round2([...before.values()].reduce((sum, t) => sum + t.balance, 0));
        const workAmount = round2(entries.reduce((sum, e) => sum + e.totalAmount, 0));
        const paidAmount = round2(payments.reduce((sum, p) => sum + p.amount, 0));
        const weight = Math.round(entries.reduce((sum, e) => sum + e.weight, 0) * 1000) / 1000;

        return successResponse(res, 200, "Scrap cleaning ledger fetched successfully.", {
            month,
            summary: {
                opening,
                weight,
                workAmount,
                paidAmount,
                closing: round2(opening + workAmount - paidAmount),
                averageRate: weight > 0 ? round2(workAmount / weight) : 0,
            },
            entries,
            payments,
        });
    } catch (error) {
        return sendError(res, error, "Get Scrap Cleaning Ledger");
    }
};

// ============================== Work entries ==============================

const applyEntry = async (entry, body) => {
    const date = normalizeToUtcMidnight(body.date);
    if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid date.");
    await findActiveTeam(body.teamId);

    Object.assign(entry, {
        teamId: body.teamId,
        date,
        weight: body.weight,
        rate: body.rate,
        totalAmount: round2(body.weight * body.rate),
        remark: body.remark || "",
    });
    await entry.save();
    return ScrapCleaning.findById(entry._id).populate("teamId", "name").populate("createdBy", "name email").lean();
};

export const addEntry = async (req, res) => {
    const userId = req.user?._id || req.userId;
    try {
        const entry = await applyEntry(new ScrapCleaning({ createdBy: userId }), req.body);
        return successResponse(res, 201, "Scrap cleaning entry added successfully.", { entry });
    } catch (error) {
        return sendError(res, error, "Add Scrap Cleaning Entry");
    }
};

export const updateEntry = async (req, res) => {
    const { entryId } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(entryId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid entry ID provided.");
    }
    try {
        const existing = await ScrapCleaning.findById(entryId);
        if (!existing) throw new HttpError(404, "ENTRY_NOT_FOUND", "Scrap cleaning entry not found.");
        assertCanModify(existing, userId, "cleaning entry", "update");

        const entry = await applyEntry(existing, req.body);
        return successResponse(res, 200, "Scrap cleaning entry updated successfully.", { entry });
    } catch (error) {
        return sendError(res, error, "Update Scrap Cleaning Entry");
    }
};

export const deleteEntry = async (req, res) => {
    const { entryId } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(entryId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid entry ID provided.");
    }
    try {
        const existing = await ScrapCleaning.findById(entryId);
        if (!existing) throw new HttpError(404, "ENTRY_NOT_FOUND", "Scrap cleaning entry not found.");
        assertCanModify(existing, userId, "cleaning entry", "delete");

        await ScrapCleaning.deleteOne({ _id: existing._id });
        return successResponse(res, 200, "Scrap cleaning entry deleted successfully.");
    } catch (error) {
        return sendError(res, error, "Delete Scrap Cleaning Entry");
    }
};

// ============================== Payments ==============================

const paymentRemark = (team, receiverName, remark) =>
    `Scrap cleaning payment to ${team.name} (received by ${receiverName})${remark ? ` - ${remark}` : ""}`.slice(0, 250);

const populatePayment = (id) =>
    CleaningPayment.findById(id)
        .populate("teamId", "name")
        .populate("receivedBy", "name employeeCode contact")
        .populate("createdBy", "name email")
        .populate("transactionId")
        .lean();

/**
 * Writes the payment and keeps its cash-book line and the account balance in step:
 * the account moves by (previous amount − new amount), so an edit only applies the difference.
 */
const applyPayment = async ({ payment, body, userId, session }) => {
    const date = normalizeToUtcMidnight(body.date);
    if (!date) throw new HttpError(400, "INVALID_DATE", "Please provide a valid payment date.");

    const team = await findActiveTeam(body.teamId, session);
    // The person who took the money must be on the team (a member removed later keeps old payments valid)
    const isMember = team.members.some((m) => String(m) === String(body.receivedBy));
    const unchangedReceiver = String(payment.receivedBy || "") === String(body.receivedBy) && String(payment.teamId || "") === String(team._id);
    if (!isMember && !unchangedReceiver) {
        throw new HttpError(400, "NOT_A_MEMBER", `The person receiving the money must be a member of team "${team.name}".`);
    }
    const receiver = await Employee.findById(body.receivedBy).select("name").session(session).lean();
    if (!receiver) throw new HttpError(404, "EMPLOYEE_NOT_FOUND", "The selected receiver was not found.");

    const amount = round2(body.amount);
    const previousAmount = round2(payment.amount || 0);
    const mode = body.paymentMode || "Cash";
    const remark = body.remark || "";

    Object.assign(payment, {
        teamId: team._id,
        date,
        amount,
        paymentMode: mode,
        receivedBy: receiver._id,
        receivedByName: receiver.name,
        remark,
    });

    const txnFields = {
        date,
        cleaningTeamId: team._id,
        totalAmount: amount,
        transactionMode: mode,
        transactionType: "Debit",
        remark: paymentRemark(team, receiver.name, remark),
        source: { docType: "CLEANING", docId: payment._id },
        settlement: { accountBalanceChange: -amount },
    };

    const existingTxn = payment.transactionId ? await Transaction.findById(payment.transactionId).session(session) : null;
    if (existingTxn) {
        Object.assign(existingTxn, txnFields);
        await existingTxn.save({ session });
    } else {
        const [txn] = await Transaction.create([{ ...txnFields, createdBy: userId }], { session });
        payment.transactionId = txn._id;
    }

    await adjustCash(previousAmount - amount, userId, session);
    await payment.save({ session });
    return payment;
};

export const addPayment = async (req, res) => {
    const userId = req.user?._id || req.userId;
    try {
        const payment = await withTransaction((session) =>
            applyPayment({ payment: new CleaningPayment({ createdBy: userId }), body: req.body, userId, session })
        );
        queueVoucherEmail("CLEANING", payment._id);
        return successResponse(res, 201, "Cleaning team payment recorded successfully.", {
            payment: await populatePayment(payment._id),
        });
    } catch (error) {
        return sendError(res, error, "Add Cleaning Payment");
    }
};

export const updatePayment = async (req, res) => {
    const { paymentId } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
    }
    try {
        await withTransaction(async (session) => {
            const payment = await CleaningPayment.findById(paymentId).session(session);
            if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Cleaning team payment not found.");
            assertCanModify(payment, userId, "payment", "update");
            await applyPayment({ payment, body: req.body, userId, session });
        });
        queueVoucherEmail("CLEANING", paymentId, { action: "updated" });
        return successResponse(res, 200, "Cleaning team payment updated successfully.", {
            payment: await populatePayment(paymentId),
        });
    } catch (error) {
        return sendError(res, error, "Update Cleaning Payment");
    }
};

export const deletePayment = async (req, res) => {
    const { paymentId } = req.params;
    const userId = req.user?._id || req.userId;
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        return errorResponse(res, 400, "INVALID_ID", "Invalid payment ID provided.");
    }
    try {
        // The record is gone once deleted, so capture what the email needs first
        const snapshot = await snapshotVoucher("CLEANING", paymentId);
        await withTransaction(async (session) => {
            const payment = await CleaningPayment.findById(paymentId).session(session);
            if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Cleaning team payment not found.");
            assertCanModify(payment, userId, "payment", "delete");

            if (payment.transactionId) {
                await Transaction.deleteOne({ _id: payment.transactionId }).session(session);
            }
            await adjustCash(payment.amount, userId, session);
            await CleaningPayment.deleteOne({ _id: payment._id }).session(session);
        });
        queueVoucherEmailFrom(snapshot, { action: "deleted" });
        return successResponse(res, 200, "Payment deleted and amount returned to the account.");
    } catch (error) {
        return sendError(res, error, "Delete Cleaning Payment");
    }
};
