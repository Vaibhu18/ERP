/**
 * Who a cash-book transaction is with, when it is not with a customer / supplier: a cleaning team, an expense,
 * or an employee (salary, or an advance given / received back). Needs the transaction with `cleaningTeamId`,
 * `expenseId` and `empId` populated (the transactions API does this). Returns { name, sub } or null.
 */
export const transactionCounterparty = (tx) => {
    if (!tx) return null;

    const team = tx.cleaningTeamId;
    if (team) return { name: team.name, sub: "Cleaning team" };

    const expense = tx.expenseId;
    if (expense) return { name: expense.category, sub: ["Expense", expense.expenseNo, expense.paidTo].filter(Boolean).join(" • ") };

    const emp = tx.empId;
    if (emp) {
        const isAdvance = tx.source?.docType === "ADVANCE";
        const sub = isAdvance ? (tx.transactionType === "Credit" ? "Employee advance received" : "Employee advance given") : "Employee salary";
        return { name: emp.name, sub: [sub, emp.employeeCode].filter(Boolean).join(" • ") };
    }

    return null;
};
