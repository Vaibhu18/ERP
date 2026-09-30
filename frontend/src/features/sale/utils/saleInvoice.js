import { BRAND } from "@/config/brand";
import { amountInWords, formatDateIN, formatINR } from "@/utils/format";
import { downloadInvoicePdf } from "@/lib/pdf/invoice";
import { invoicePaymentBlock } from "@/utils/partyLedger";
import { billNumber as billNo, customerCode } from "@/utils/documentNumber";

const DEFAULT_NOTE = "Goods sold are subject to realization of payment. Thank you for your continued partnership and trust.";
const TERMS =
    "Goods once sold will not be returned or exchanged. Subject to local jurisdiction. Payment due according to mutually agreed settlement schedule.";

/** Sale bill → the `invoice` object rendered by both InvoicePreview (screen) and InvoiceDocument (PDF). */
export const buildSaleInvoice = (sell) => {
    if (!sell) return null;

    const customer = sell.custId || {};
    const customerName =
        customer.customerType === "Party"
            ? customer.companyName || customer.ownerName || "Party Client"
            : customer.farmerName || customer.name || "Customer Client";
    const customerContact = customer.contact || customer.phone || "";

    const products = sell.products || [];
    const rawTotal = products.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const discount = Number(sell.discount || 0);
    const grandTotal = Number(sell.totalAmount ?? Math.max(0, rawTotal - discount));
    const mode = sell.transactionMode || "";
    const billNumber = billNo(sell);

    // Paid / set-off / due / closing balance from the party ledger (server's `payment` summary)
    const payment = invoicePaymentBlock(sell.payment, "SALE", mode);

    return {
        title: "SALE INVOICE",
        number: billNumber,
        date: formatDateIN(sell.date || new Date()),
        meta: payment.meta,
        status: payment.status,
        party: {
            label: "Bill To",
            name: customerName,
            lines: [
                [customer.customerType, customerCode(customer)].filter(Boolean).join(" · "),
                customer.address,
                customerContact && `Phone: ${customerContact}`,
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
                    sub: [isQty ? "Unit: Pieces" : "Unit: Kg", item.productId?.category].filter(Boolean).join(" · "),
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
            left: { label: "Receiver's Signature", sub: customerName },
            right: { label: "Authorized Signatory", sub: `For ${BRAND.companyName}` },
        },
        fileName: `Sale_Invoice_${billNumber}`,
    };
};

export const downloadSaleInvoice = (sell) => downloadInvoicePdf(buildSaleInvoice(sell));
