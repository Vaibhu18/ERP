import { buildEmailShell, buildLetterhead } from "./emailShell.js";
import { EMAIL_TOKENS as T, badge, esc, formatDateIN, formatINR, formatTimeIST } from "./emailTokens.js";

const MAX_BILL_ROWS = 15;

const sectionTitle = (text) =>
    `<div style="font-size:10px;font-weight:700;color:${T.accent};letter-spacing:0.8px;text-transform:uppercase;margin:20px 0 6px 0;">${esc(text)}</div>`;

/** One headline figure (label, value, small caption) in a bordered tile. */
const tile = (label, value, caption, color = T.ink) => `
  <td class="stack" width="50%" valign="top" style="padding:4px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${T.line};border-radius:6px;background-color:${T.surface};border-collapse:separate;">
      <tr><td style="padding:10px 12px;">
        <div style="font-size:10px;color:${T.muted};text-transform:uppercase;letter-spacing:0.4px;">${esc(label)}</div>
        <div style="font-size:20px;font-weight:700;color:${color};margin-top:2px;">${esc(value)}</div>
        <div style="font-size:11px;color:${T.muted};margin-top:2px;">${esc(caption)}</div>
      </td></tr>
    </table>
  </td>`;

const billStatus = (total, paid) => (paid >= total ? badge("Paid", "success") : paid > 0 ? badge("Partial", "warning") : badge("Unpaid", "danger"));

const billTable = (rows, partyHeading, partyKey, empty) => {
    if (rows.length === 0) {
        return `<div style="border:1px solid ${T.line};border-radius:6px;padding:14px;font-size:12px;color:${T.muted};text-align:center;">${esc(empty)}</div>`;
    }
    const th = (label, align = "left") =>
        `<th align="${align}" style="background-color:${T.accent};color:${T.white};font-size:11px;font-weight:700;padding:7px 8px;text-align:${align};">${esc(label)}</th>`;
    const body = rows
        .slice(0, MAX_BILL_ROWS)
        .map(
            (row, i) => `
      <tr style="background-color:${i % 2 ? T.surface : T.white};">
        <td style="padding:7px 8px;border-top:1px solid ${T.line};font-size:12px;font-weight:700;color:${T.ink};">${esc(row.billNo)}</td>
        <td style="padding:7px 8px;border-top:1px solid ${T.line};font-size:12px;color:${T.text};">${esc(row[partyKey])}</td>
        <td align="right" style="padding:7px 8px;border-top:1px solid ${T.line};font-size:12px;font-weight:700;color:${T.ink};">${formatINR(row.totalAmount)}</td>
        <td align="right" style="padding:7px 8px;border-top:1px solid ${T.line};">${billStatus(row.totalAmount, row.paidAmount)}</td>
      </tr>`
        )
        .join("");
    const more = rows.length > MAX_BILL_ROWS ? `<div style="font-size:11px;color:${T.muted};padding-top:5px;">+ ${rows.length - MAX_BILL_ROWS} more bills not shown</div>` : "";
    return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${T.line};border-radius:6px;border-collapse:separate;border-spacing:0;overflow:hidden;">
    <tr>${th("Bill No.")}${th(partyHeading)}${th("Amount", "right")}${th("Status", "right")}</tr>${body}
  </table>${more}`;
};

const factRow = (label, value, color = T.ink) => `
  <tr>
    <td style="padding:4px 0;font-size:12px;color:${T.muted};">${esc(label)}</td>
    <td align="right" style="padding:4px 0;font-size:12px;font-weight:700;color:${color};">${esc(value)}</td>
  </tr>`;

const panel = (title, rows) => `
  <td class="stack" width="50%" valign="top" style="padding:4px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${T.line};border-radius:6px;border-collapse:separate;">
      <tr><td style="padding:10px 12px;">
        <div style="font-size:10px;font-weight:700;color:${T.accent};letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">${esc(title)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>
      </td></tr>
    </table>
  </td>`;

const unitLabel = (unit) => (unit === "WEIGHT" ? "Kg" : "Pcs");

/** The 6:00 PM executive summary, in the same visual language as the bill emails. */
export const buildDailySummaryEmail = (report) => {
    const { sales, purchases, cashFlow, expenses, production, scrap, attendance, lowStock, outstanding, bookBalance } = report;
    const date = formatDateIN(`${report.dateString}T00:00:00.000Z`);
    const netColor = cashFlow.net >= 0 ? T.success : T.danger;
    const salesDue = Math.max(0, sales.total - sales.paid);
    const purchasesDue = Math.max(0, purchases.total - purchases.paid);

    const stock =
        lowStock.length > 0
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${T.line};border-radius:6px;border-collapse:separate;">
                 <tr><td style="padding:6px 12px;">
                   <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                     ${lowStock.map((item) => factRow(item.name, `${Number(item.available).toLocaleString("en-IN")} ${unitLabel(item.unit)} left`, item.available <= 0 ? T.danger : T.warning)).join("")}
                   </table>
                 </td></tr>
               </table>`
            : `<div style="border:1px solid ${T.line};border-radius:6px;padding:12px;font-size:12px;color:${T.success};">All products are above the low-stock level.</div>`;

    const content = `
    ${buildLetterhead({
        title: "DAILY SUMMARY",
        meta: [
            { label: "Date", value: date },
            { label: "Sent", value: `${formatTimeIST()} IST` },
        ],
    })}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 -4px;">
      <tr>
        ${tile("Sales", formatINR(sales.total), `${sales.count} bill${sales.count === 1 ? "" : "s"} · received ${formatINR(sales.paid)}${salesDue > 0 ? ` · due ${formatINR(salesDue)}` : ""}`)}
        ${tile("Purchases", formatINR(purchases.total), `${purchases.count} bill${purchases.count === 1 ? "" : "s"} · paid ${formatINR(purchases.paid)}${purchasesDue > 0 ? ` · due ${formatINR(purchasesDue)}` : ""}`)}
      </tr>
      <tr>
        ${tile("Net cash movement", `${cashFlow.net >= 0 ? "+" : "−"}${formatINR(Math.abs(cashFlow.net))}`, `In ${formatINR(cashFlow.in)} · Out ${formatINR(cashFlow.out)}`, netColor)}
        ${tile("Expenses", formatINR(expenses.total), `${expenses.count} entr${expenses.count === 1 ? "y" : "ies"} recorded`)}
      </tr>
    </table>

    ${sectionTitle("Sales")}
    ${billTable(sales.list, "Customer", "customerName", "No sale bills today.")}

    ${sectionTitle("Purchases")}
    ${billTable(purchases.list, "Supplier", "supplierName", "No purchase bills today.")}

    ${sectionTitle("Position")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 -4px;">
      <tr>
        ${panel("Cash & parties", [
            factRow("Book balance", formatINR(bookBalance)),
            factRow("To receive from parties", formatINR(outstanding.receivable), T.warning),
            factRow("To pay to parties", formatINR(outstanding.payable), T.warning),
        ])}
        ${panel("Production & cleaning", [
            factRow("Produced (pieces)", `${Number(production.pieces).toLocaleString("en-IN")} Pcs`),
            factRow("Produced (weight)", `${Number(production.kilograms).toLocaleString("en-IN")} Kg`),
            factRow("Scrap cleaning", `${scrap.count} · ${formatINR(scrap.total)}`),
        ])}
      </tr>
      <tr>
        ${panel("Attendance", [
            factRow("Full day", String(attendance.present), T.success),
            factRow("Half day", String(attendance.halfDay)),
            factRow("Absent", String(attendance.absent), attendance.absent > 0 ? T.danger : T.ink),
        ])}
        <td class="stack" width="50%"></td>
      </tr>
    </table>

    ${sectionTitle(`Low stock (${lowStock.length})`)}
    ${stock}`;

    return buildEmailShell({
        title: `Daily Summary ${date}`,
        preheader: `Sales ${formatINR(sales.total)} · Purchases ${formatINR(purchases.total)} · Net cash ${formatINR(cashFlow.net)}`,
        content,
    });
};
