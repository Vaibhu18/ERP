import BRAND from "../../config/brand.js";
import { EMAIL_TOKENS as T, badge, esc } from "./emailTokens.js";
import { buildEmailShell, buildLetterhead } from "./emailShell.js";
import { itemsTable, note, partyCard, settlementGrid, totalsBlock } from "./invoiceLayout.js";

/**
 * Voucher email for money movements that are not bills: party receipts / payments, salary, advances,
 * expenses and cleaning-team payments. Same letterhead, card and footer as the bill emails.
 *
 * A `voucher` is a plain object built by services/voucher.service.js:
 * { title, number, date, meta: [{label, value}], summary?: "one-line plain-language statement", party: {label, name, lines},
 *   details: {title, items: [{label, value, tone}]}, items?: {columns, rows},
 *   totals: {rows, grand: {label, value}}, amountInWords, note?: {title, text}, headline, subject }
 */

const ACTIONS = {
    recorded: { notice: "New transaction recorded", pill: "RECORDED", tone: "success" },
    updated: { notice: "Transaction updated", pill: "UPDATED", tone: "warning" },
    deleted: { notice: "Transaction deleted", pill: "DELETED", tone: "danger" },
};

export const buildVoucherEmail = (voucher, { action = "recorded" } = {}) => {
    const cfg = ACTIONS[action] || ACTIONS.recorded;
    const hasItems = voucher.items?.rows?.length > 0;
    const grandLabel = action === "deleted" ? `${voucher.totals.grand.label} (reversed)` : voucher.totals.grand.label;

    const content = `
    ${buildLetterhead({
        title: voucher.title,
        meta: [{ label: "No.", value: voucher.number }, { label: "Date", value: voucher.date }, ...(voucher.meta || [])].filter((m) => m.value),
        status: badge(cfg.pill, cfg.tone),
    })}

    ${
        action === "deleted"
            ? `<div style="margin-bottom:16px;padding:10px 12px;border:1px solid ${T.danger};background-color:${T.dangerSoft};border-radius:6px;font-size:12px;color:${T.danger};font-weight:600;">This record was deleted and its amounts have been reversed in the accounts.</div>`
            : ""
    }

    ${
        voucher.summary
            ? `<div style="margin-bottom:16px;padding:10px 12px;border:1px solid ${T.line};border-left:3px solid ${T.accent};background-color:${T.accentSoft};border-radius:6px;font-size:13px;color:${T.ink};font-weight:600;line-height:1.5;">${esc(voucher.summary)}</div>`
            : ""
    }

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:16px;">
      <tr>
        <td class="stack" width="50%" valign="top" style="padding-right:8px;">${partyCard(voucher.party)}</td>
        ${voucher.details?.items?.length ? `<td class="stack stack-gap" width="50%" valign="top" style="padding-left:8px;">${settlementGrid(voucher.details)}</td>` : ""}
      </tr>
    </table>

    ${hasItems ? `<div style="margin-bottom:14px;">${itemsTable(voucher.items.columns, voucher.items.rows)}</div>` : ""}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:${hasItems ? 0 : 4}px;">
      <tr>
        <td class="stack" valign="top" style="padding-right:16px;">
          ${note("Amount in Words", voucher.amountInWords)}
          ${voucher.note?.text ? note(voucher.note.title, voucher.note.text, 10) : ""}
        </td>
        <td class="stack stack-gap" width="250" valign="top">${totalsBlock({ rows: voucher.totals.rows || [], grand: { ...voucher.totals.grand, label: grandLabel } })}</td>
      </tr>
    </table>`;

    return buildEmailShell({
        title: `${voucher.title} ${voucher.number}`,
        preheader: `${cfg.notice}: ${voucher.headline}`,
        notice: `<strong style="color:${T.accent};">${esc(cfg.notice)}</strong> &middot; ${esc(voucher.headline)} &middot; ${esc(BRAND.companyName)}`,
        content,
    });
};
