import BRAND from "../../config/brand.js";
import { billPaymentBlock } from "./billPayment.js";
import { buildInvoiceEmail } from "./invoiceLayout.js";
import { amountInWords, esc, formatDateIN, formatINR } from "./emailTokens.js";

const DEFAULT_NOTE = "Goods sold are subject to realization of payment. Thank you for your continued partnership and trust.";
const TERMS =
    "Goods once sold will not be returned or exchanged. Subject to local jurisdiction. Payment due according to mutually agreed settlement schedule.";

export const customerName = (customer = {}) =>
    customer.customerType === "Party"
        ? customer.companyName || customer.ownerName || "Party Client"
        : customer.farmerName || customer.companyName || "Customer Client";

/**
 * Sale bill (with `custId` and `products.productId` populated and a `payment` summary) → the `invoice` object.
 * Port of buildSaleInvoice in frontend/src/features/sale/utils/saleInvoice.js.
 */
export const buildSaleInvoice = (sell) => {
    const customer = sell.custId || {};
    const name = customerName(customer);
    const products = sell.products || [];
    const rawTotal = products.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const discount = Number(sell.discount || 0);
    const grandTotal = Number(sell.totalAmount ?? Math.max(0, rawTotal - discount));
    const payment = billPaymentBlock(sell.payment, "SALE", sell.transactionMode || "");

    return {
        title: "SALE INVOICE",
        number: sell.billNo || String(sell._id).slice(-8).toUpperCase(),
        date: formatDateIN(sell.date),
        meta: payment.meta,
        status: payment.status,
        party: {
            label: "Bill To",
            name,
            lines: [
                [customer.customerType, customer.customerCode].filter(Boolean).join(" · "),
                customer.address,
                customer.contact && `Phone: ${customer.contact}`,
                customer.gstin && `GSTIN: ${customer.gstin}`,
            ],
        },
        settlement: payment.settlement,
        columns: [
            { label: "#", width: "6%", align: "center" },
            { label: "Item Description", width: "40%" },
            { label: "Quantity", width: "16%", align: "right" },
            { label: "Rate", width: "18%", align: "right" },
            { label: "Amount", width: "20%", align: "right" },
        ],
        rows: products.map((item, index) => {
            const isQty = item.unit === "QTY";
            return [
                String(index + 1),
                {
                    text: item.productId?.name || item.productName || "Product Item",
                    strong: true,
                    sub: isQty ? "Unit: Pieces" : "Unit: Kg",
                },
                isQty ? `${item.quantity || 0} Pcs` : `${Number(item.weight || 0).toFixed(2)} Kg`,
                formatINR(item.rate),
                { text: formatINR(item.total), strong: true },
            ];
        }),
        totals: {
            rows: [
                { label: "Subtotal", value: formatINR(rawTotal) },
                discount > 0 && { label: "Discount", value: `− ${formatINR(discount)}`, tone: "success" },
            ].filter(Boolean),
            grand: { label: "Total Due", value: formatINR(grandTotal) },
        },
        amountInWords: amountInWords(grandTotal),
        note: { title: "Note", text: sell.remark || DEFAULT_NOTE },
        terms: { title: "Terms & Conditions", text: TERMS },
        closing: "Thank you for your business",
        signatures: {
            left: { label: "Receiver's Signature", sub: name },
            right: { label: "Authorized Signatory", sub: `For ${BRAND.companyName}` },
        },
    };
};

/** audience: "owner" (internal notification) or "client" (the customer's own copy) */
export const buildSaleBillEmail = (sell, { updated = false, audience = "owner" } = {}) => {
    const invoice = buildSaleInvoice(sell);
    return buildInvoiceEmail(invoice, {
        preheader: `${updated ? "Updated sale bill" : "Sale bill"} ${invoice.number} · ${invoice.party.name} · ${invoice.totals.grand.value}`,
        notice:
            audience === "client"
                ? `<strong style="color:#534685;">${updated ? "Updated invoice" : "Your invoice"}</strong> from ${esc(BRAND.companyName)} &middot; ${esc(invoice.number)}`
                : `<strong style="color:#534685;">${updated ? "Sale bill updated" : "New sale bill recorded"}</strong> &middot; ${esc(invoice.number)}`,
    });
};
