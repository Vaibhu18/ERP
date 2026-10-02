import BRAND from "../../config/brand.js";
import { billPaymentBlock } from "./billPayment.js";
import { buildInvoiceEmail } from "./invoiceLayout.js";
import { amountInWords, esc, formatDateIN, formatINR } from "./emailTokens.js";

const DEFAULT_NOTE = "Purchased raw materials / items verified for quality and accepted.";
const TERMS =
    "All goods received and verified against supplier delivery note. Payment settlement processed in accordance with procurement terms.";

// Line figures; subTotal / total fall back to qty × rate (+ GST) for older bills
const lineAmounts = (item, isGst) => {
    const qty = Number(item.amount || 0);
    const rate = Number(item.rate || 0);
    const subTotal = Number(item.subTotal) || Number((qty * rate).toFixed(2));
    const cgstRate = Number(item.cgst) || 0;
    const sgstRate = Number(item.sgst) || 0;
    const cgst = isGst ? (subTotal * cgstRate) / 100 : 0;
    const sgst = isGst ? (subTotal * sgstRate) / 100 : 0;
    const total = Number(item.total) || Number((subTotal + cgst + sgst).toFixed(2));
    return { qty, rate, subTotal, cgstRate, sgstRate, cgst, sgst, total };
};

export const supplierName = (supplier = {}) =>
    supplier.customerType === "Party"
        ? supplier.companyName || supplier.ownerName || "Supplier / Party"
        : supplier.farmerName || supplier.companyName || "Supplier / Farmer";

/**
 * Purchase bill (with `custId` populated and a `payment` summary) → the `invoice` object.
 * Port of buildPurchaseInvoice in frontend/src/features/purchase/utils/purchaseInvoice.js.
 */
export const buildPurchaseInvoice = (purchase) => {
    const supplier = purchase.custId || {};
    const name = supplierName(supplier);
    const billType = purchase.billType || "Normal";
    const isGst = billType === "GST";
    const lines = (purchase.products || []).map((item) => ({ item, ...lineAmounts(item, isGst) }));
    const sum = (key) => lines.reduce((total, line) => total + line[key], 0);
    const rawTotal = lines.reduce((total, line) => total + (Number(line.item.total) || 0), 0);
    const discount = Number(purchase.discount || 0);
    const grandTotal = Number(purchase.totalAmount ?? Math.max(0, rawTotal - discount));
    const payment = billPaymentBlock(purchase.payment, "PURCHASE", purchase.transactionMode || "");

    return {
        title: isGst ? "PURCHASE TAX INVOICE" : "PURCHASE BILL",
        number: purchase.billNo || String(purchase._id).slice(-8).toUpperCase(),
        date: formatDateIN(purchase.date),
        meta: [{ label: "Bill Type", value: billType }, ...payment.meta],
        status: payment.status,
        party: {
            label: "Supplier / Vendor",
            name,
            lines: [
                [supplier.customerType, supplier.customerCode].filter(Boolean).join(" · "),
                supplier.address,
                supplier.contact && `Phone: ${supplier.contact}`,
                supplier.gstin && `GSTIN: ${supplier.gstin}`,
            ],
        },
        settlement: payment.settlement,
        columns: isGst
            ? [
                  { label: "#", width: "5%", align: "center" },
                  { label: "Item Description", width: "27%" },
                  { label: "Qty", width: "9%", align: "right" },
                  { label: "Rate", width: "13%", align: "right" },
                  { label: "Taxable", width: "14%", align: "right" },
                  { label: "CGST", width: "10%", align: "right" },
                  { label: "SGST", width: "10%", align: "right" },
                  { label: "Amount", width: "12%", align: "right" },
              ]
            : [
                  { label: "#", width: "6%", align: "center" },
                  { label: "Item Description", width: "40%" },
                  { label: "Qty", width: "12%", align: "right" },
                  { label: "Rate", width: "20%", align: "right" },
                  { label: "Amount", width: "22%", align: "right" },
              ],
        rows: lines.map((line, index) => {
            const itemName = { text: line.item.productName || "Purchase Item", strong: true };
            const amount = { text: formatINR(line.total), strong: true };
            return isGst
                ? [
                      String(index + 1),
                      itemName,
                      String(line.qty),
                      formatINR(line.rate),
                      formatINR(line.subTotal),
                      { text: formatINR(line.cgst), sub: `@ ${line.cgstRate}%` },
                      { text: formatINR(line.sgst), sub: `@ ${line.sgstRate}%` },
                      amount,
                  ]
                : [String(index + 1), itemName, String(line.qty), formatINR(line.rate), amount];
        }),
        totals: {
            rows: [
                { label: "Item Subtotal", value: formatINR(sum("subTotal")) },
                isGst && { label: "CGST", value: `+ ${formatINR(sum("cgst"))}` },
                isGst && { label: "SGST", value: `+ ${formatINR(sum("sgst"))}` },
                discount > 0 && { label: "Discount", value: `− ${formatINR(discount)}`, tone: "success" },
            ].filter(Boolean),
            grand: { label: "Total Amount", value: formatINR(grandTotal) },
        },
        amountInWords: amountInWords(grandTotal),
        note: { title: "Remark / Note", text: purchase.remark || DEFAULT_NOTE },
        terms: { title: "Terms & Verification", text: TERMS },
        closing: "Procurement & Supply Receipt",
        signatures: {
            left: { label: "Supplier's Signature", sub: name },
            right: { label: "Authorized Receiver / Store", sub: `For ${BRAND.companyName}` },
        },
    };
};

/** audience: "owner" (internal notification) or "client" (the supplier's own copy) */
export const buildPurchaseBillEmail = (purchase, { updated = false, audience = "owner" } = {}) => {
    const invoice = buildPurchaseInvoice(purchase);
    return buildInvoiceEmail(invoice, {
        preheader: `${updated ? "Updated purchase bill" : "Purchase bill"} ${invoice.number} · ${invoice.party.name} · ${invoice.totals.grand.value}`,
        notice:
            audience === "client"
                ? `<strong style="color:#534685;">${updated ? "Updated purchase bill" : "Purchase bill"}</strong> recorded by ${esc(BRAND.companyName)} &middot; ${esc(invoice.number)}`
                : `<strong style="color:#534685;">${updated ? "Purchase bill updated" : "New purchase bill recorded"}</strong> &middot; ${esc(invoice.number)}`,
    });
};
