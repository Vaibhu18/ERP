import { EMAIL_TOKENS as T, esc, toneColor } from "./emailTokens.js";
import { buildEmailShell, buildLetterhead } from "./emailShell.js";

/**
 * Generic bill email, the HTML twin of frontend/src/lib/pdf/InvoiceDocument.jsx.
 * Sale and purchase bills (and later documents) are described by one plain `invoice` object:
 *
 * { title, number, date, meta: [{label, value}], status: "<badge html>",
 *   party: {label, name, lines: []}, settlement: {title, items: [{label, value, tone}]},
 *   columns: [{label, width, align}], rows: [[cell]], totals: {rows: [{label, value, tone}], grand: {label, value}},
 *   amountInWords, note: {title, text}, terms: {title, text}, closing,
 *   signatures: {left: {label, sub}, right: {label, sub}} }
 * where a cell is a string or {text, strong, sub}.
 */

const sectionTitle = (text) =>
    `<div style="font-size:10px;font-weight:700;color:${T.accent};letter-spacing:0.8px;text-transform:uppercase;margin-bottom:6px;">${esc(text)}</div>`;

export const note = (title, text, marginTop = 0) => `
  <div style="margin-top:${marginTop}px;">
    <div style="font-size:11px;font-weight:700;color:${T.ink};">${esc(title)}</div>
    <div style="font-size:11px;color:${T.muted};margin-top:2px;line-height:1.5;">${esc(text)}</div>
  </div>`;

export const partyCard = (party) => `
  ${sectionTitle(party.label)}
  <div style="border:1px solid ${T.line};border-radius:6px;padding:10px 12px;">
    <div style="font-size:14px;font-weight:700;color:${T.ink};margin-bottom:3px;">${esc(party.name)}</div>
    ${party.lines.filter(Boolean).map((l) => `<div style="font-size:12px;color:${T.text};margin-top:1px;line-height:1.4;">${esc(l)}</div>`).join("")}
  </div>`;

export const settlementGrid = (settlement) => {
    const cells = settlement.items.map(
        (item) => `
        <td width="50%" valign="top" style="padding:6px 8px;">
          <div style="font-size:11px;color:${T.muted};margin-bottom:1px;">${esc(item.label)}</div>
          <div style="font-size:13px;font-weight:600;color:${toneColor(item.tone)};">${esc(item.value)}</div>
        </td>`
    );
    const rows = [];
    for (let i = 0; i < cells.length; i += 2) rows.push(`<tr>${cells[i]}${cells[i + 1] || `<td width="50%"></td>`}</tr>`);

    return `
  ${sectionTitle(settlement.title)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${T.line};border-radius:6px;background-color:${T.surface};border-collapse:separate;border-spacing:0;">
    ${rows.join("")}
  </table>`;
};

export const itemsTable = (columns, rows) => {
    const cell = (value, column) => {
        const c = typeof value === "object" && value !== null ? value : { text: value };
        return `
        <div style="font-size:12px;${c.strong ? `font-weight:700;color:${T.ink};` : `color:${T.text};`}">${esc(c.text)}</div>${
            c.sub ? `<div style="font-size:10px;color:${T.muted};margin-top:1px;">${esc(c.sub)}</div>` : ""
        }`;
    };

    const head = columns
        .map(
            (c) =>
                `<th align="${c.align || "left"}" width="${c.width}" style="background-color:${T.accent};color:${T.white};font-size:11px;font-weight:700;padding:8px 8px;text-align:${c.align || "left"};">${esc(c.label)}</th>`
        )
        .join("");

    const body = rows
        .map(
            (row, index) => `
      <tr style="background-color:${index % 2 ? T.surface : T.white};">
        ${row.map((value, i) => `<td align="${columns[i].align || "left"}" valign="top" style="padding:8px 8px;border-top:1px solid ${T.line};text-align:${columns[i].align || "left"};">${cell(value, columns[i])}</td>`).join("")}
      </tr>`
        )
        .join("");

    return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${T.line};border-radius:6px;border-collapse:separate;border-spacing:0;overflow:hidden;">
    <tr>${head}</tr>${body}
  </table>`;
};

export const totalsBlock = ({ rows, grand }) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${rows
        .map(
            (r) => `
    <tr>
      <td style="padding:3px 2px;font-size:12px;color:${T.muted};">${esc(r.label)}</td>
      <td align="right" style="padding:3px 2px;font-size:12px;font-weight:600;color:${toneColor(r.tone)};">${esc(r.value)}</td>
    </tr>`
        )
        .join("")}
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px;background-color:${T.accent};border-radius:6px;">
    <tr>
      <td style="padding:10px 12px;font-size:11px;font-weight:700;color:${T.white};letter-spacing:0.6px;text-transform:uppercase;">${esc(grand.label)}</td>
      <td align="right" style="padding:10px 12px;font-size:18px;font-weight:700;color:${T.white};">${esc(grand.value)}</td>
    </tr>
  </table>`;

const signatures = ({ left, right }) => {
    const slot = (s, align) => `
      <td width="42%" align="center" valign="top" style="border-top:1px solid ${T.faint};padding-top:5px;">
        <div style="font-size:12px;font-weight:600;color:${T.ink};text-align:center;">${esc(s.label)}</div>
        <div style="font-size:10px;color:${T.muted};text-align:center;">${esc(s.sub)}</div>
      </td>`;
    return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:38px;">
    <tr>${slot(left)}<td width="16%">&nbsp;</td>${slot(right)}</tr>
  </table>`;
};

export const buildInvoiceEmail = (invoice, { preheader, notice } = {}) => {
    const content = `
    ${buildLetterhead({
        title: invoice.title,
        meta: [{ label: "No.", value: invoice.number }, { label: "Date", value: invoice.date }, ...(invoice.meta || [])],
        status: invoice.status,
    })}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:16px;">
      <tr>
        <td class="stack" width="50%" valign="top" style="padding-right:8px;">${partyCard(invoice.party)}</td>
        ${invoice.settlement ? `<td class="stack stack-gap" width="50%" valign="top" style="padding-left:8px;">${settlementGrid(invoice.settlement)}</td>` : ""}
      </tr>
    </table>

    ${itemsTable(invoice.columns, invoice.rows)}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
      <tr>
        <td class="stack" valign="top" style="padding-right:16px;">
          ${note("Amount in Words", invoice.amountInWords)}
          ${invoice.note?.text ? note(invoice.note.title, invoice.note.text, 10) : ""}
          ${invoice.closing ? `<div style="font-size:14px;font-weight:700;color:${T.accent};margin-top:12px;">${esc(invoice.closing)}</div>` : ""}
        </td>
        <td class="stack stack-gap" width="250" valign="top">${totalsBlock(invoice.totals)}</td>
      </tr>
    </table>

    ${invoice.terms?.text ? `<div style="margin-top:18px;">${note(invoice.terms.title, invoice.terms.text)}</div>` : ""}

    ${signatures(invoice.signatures)}`;

    return buildEmailShell({ title: `${invoice.title} ${invoice.number}`, preheader, notice, content });
};
