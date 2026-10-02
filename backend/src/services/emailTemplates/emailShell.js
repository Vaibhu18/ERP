import { readFileSync } from "node:fs";
import BRAND from "../../config/brand.js";
import { EMAIL_TOKENS as T, esc } from "./emailTokens.js";

// The logo ships with the email as an inline (CID) attachment: Gmail and Outlook block remote and data: images by default.
export const LOGO_CID = "brand-logo@erp";

let logoContent = null;
try {
    logoContent = readFileSync(new URL("../../assets/logo.jpg", import.meta.url));
} catch {
    // No logo on disk: the letterhead falls back to the brand name alone
}

/** Nodemailer attachments for the inline logo (empty when the file is missing). */
export const logoAttachments = () =>
    logoContent ? [{ filename: "logo.jpg", content: logoContent, cid: LOGO_CID, contentDisposition: "inline" }] : [];

// Gmail turns bare addresses into blue links; an explicit style keeps the text in the letterhead's colour
const mailLink = (address) => `<a href="mailto:${esc(address)}" style="color:${T.muted};text-decoration:none;">${esc(address)}</a>`;

/**
 * Letterhead, laid out like the bill PDFs: logo + company on the left, document title,
 * number / date rows and status pill on the right, accent rule underneath.
 * meta: [{label, value}], status: {label, tone}
 */
export const buildLetterhead = ({ title, meta = [], status }) => {
    const brandLines = [
        esc(BRAND.address),
        [esc(BRAND.phone), BRAND.email && mailLink(BRAND.email)].filter(Boolean).join("  ·  "),
        BRAND.gstin && `GSTIN: ${esc(BRAND.gstin)}`,
    ].filter(Boolean);

    const metaRows = meta
        .filter(Boolean)
        .map(
            (m) => `
              <tr>
                <td align="right" style="padding:2px 8px 0 0;font-size:11px;color:${T.muted};">${esc(m.label)}</td>
                <td align="right" style="padding:2px 0 0 0;font-size:12px;font-weight:700;color:${T.ink};">${esc(m.value)}</td>
              </tr>`
        )
        .join("");

    return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td class="stack" valign="top">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
              ${logoContent ? `<td valign="top" style="padding-right:12px;"><img src="cid:${LOGO_CID}" width="50" height="45" alt="${esc(BRAND.name)}" style="display:block;width:50px;height:45px;border:0;"></td>` : ""}
              <td valign="top">
                <div style="font-size:22px;font-weight:700;color:${T.accent};line-height:1.2;">${esc(BRAND.name)}</div>
                <div style="font-size:13px;font-weight:600;color:${T.ink};margin-top:1px;">${esc(BRAND.companyName)}</div>
                ${brandLines.map((l) => `<div style="font-size:11px;color:${T.muted};margin-top:2px;line-height:1.35;">${l}</div>`).join("")}
              </td>
            </tr>
          </table>
        </td>
        <td valign="top" align="right" class="stack stack-gap doc-block" style="width:270px;">
          <div style="font-size:19px;font-weight:700;color:${T.ink};letter-spacing:0.8px;text-align:right;white-space:nowrap;margin-bottom:4px;">${esc(title)}</div>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right">${metaRows}</table>
          ${status ? `<div style="clear:both;text-align:right;padding-top:8px;">${status}</div>` : ""}
        </td>
      </tr>
    </table>
    <div style="height:2px;line-height:2px;font-size:2px;background-color:${T.accent};margin:14px 0 18px 0;border-radius:1px;">&nbsp;</div>`;
};

/**
 * Master email document: grey page, one white card, optional notification line above it
 * (what happened), and the same footer line the bills carry.
 */
export const buildEmailShell = ({ title, preheader = "", notice = "", content }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light only">
  <title>${esc(title)}</title>
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; }
    @media only screen and (max-width: 680px) {
      .outer { padding: 8px 4px !important; }
      .card { padding: 16px 12px !important; }
      .stack { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; }
      .stack-gap { padding-top: 12px !important; }
      .doc-block { width: auto !important; }
      .hide-sm { display: none !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${T.page};font-family:${T.fontStack};color:${T.text};-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${T.page};">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${T.page};">
    <tr>
      <td class="outer" align="center" style="padding:20px 10px;">
        <table role="presentation" width="680" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:680px;">
          ${notice ? `<tr><td style="padding:0 4px 10px 4px;font-size:12px;color:${T.muted};">${notice}</td></tr>` : ""}
          <tr>
            <td class="card" style="background-color:${T.white};border:1px solid ${T.line};border-radius:10px;padding:28px 30px;">
              ${content}
            </td>
          </tr>
          <tr>
            <td style="padding:12px 4px 0 4px;font-size:10px;color:${T.faint};line-height:1.5;">
              Computer-generated document from ${esc(BRAND.name)} ERP. No signature is required unless stated. Powered by ${esc(BRAND.poweredBy)}.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
