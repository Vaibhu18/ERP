import { BRAND } from "@/config/brand";
import { amountInWords, formatDateIN, formatINR } from "@/utils/format";
import { downloadInvoicePdf } from "@/lib/pdf/invoice";
import { invoicePaymentBlock } from "@/utils/partyLedger";
import { billNumber as billNo, customerCode } from "@/utils/documentNumber";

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

/** Purchase bill → the `invoice` object rendered by both InvoicePreview (screen) and InvoiceDocument (PDF). */
export const buildPurchaseInvoice = (purchase) => {
    if (!purchase) return null;

    const supplier = purchase.custId || {};
    const supplierName =
        supplier.customerType === "Party"
            ? supplier.companyName || supplier.ownerName || "Supplier / Party"
            : supplier.farmerName || supplier.name || "Supplier / Farmer";
    const supplierContact = supplier.contact || supplier.phone || "";

    const billType = purchase.billType || "Normal";
    const isGst = billType === "GST";
    const lines = (purchase.products || []).map((item) => ({ item, ...lineAmounts(item, isGst) }));
    const sum = (key) => lines.reduce((total, line) => total + line[key], 0);
    const subTotalSum = sum("subTotal");
    const cgstSum = sum("cgst");
    const sgstSum = sum("sgst");
    const rawTotal = lines.reduce((total, line) => total + (Number(line.item.total) || 0), 0);
    const discount = Number(purchase.discount || 0);
    const grandTotal = Number(purchase.totalAmount ?? Math.max(0, rawTotal - discount));
    const mode = purchase.transactionMode || "";
    const billNumber = billNo(purchase);

    // Paid / set-off / due / closing balance from the party ledger (server's `payment` summary)
    const payment = invoicePaymentBlock(purchase.payment, "PURCHASE", mode);

    return {
        title: isGst ? "PURCHASE TAX INVOICE" : "PURCHASE BILL",
        number: billNumber,
        date: formatDateIN(purchase.date || new Date()),
        meta: [
            { label: "Bill Type", value: billType },
            ...payment.meta,
        ],
        status: payment.status,
        party: {
            label: "Supplier / Vendor",
            name: supplierName,
            lines: [
                [supplier.customerType, customerCode(supplier)].filter(Boolean).join(" · "),
                supplier.address,
                supplierContact && `Phone: ${supplierContact}`,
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
            const name = { text: line.item.productName || "Purchase Item", strong: true };
            const amount = { text: formatINR(line.total), strong: true };
            return isGst
                ? [
                      String(index + 1),
                      name,
                      String(line.qty),
                      formatINR(line.rate),
                      formatINR(line.subTotal),
                      { text: formatINR(line.cgst), sub: `@ ${line.cgstRate}%` },
                      { text: formatINR(line.sgst), sub: `@ ${line.sgstRate}%` },
                      amount,
                  ]
                : [String(index + 1), name, String(line.qty), formatINR(line.rate), amount];
        }),
        totals: {
            rows: [
                { label: "Item Subtotal", value: formatINR(subTotalSum) },
                isGst && { label: "CGST", value: `+ ${formatINR(cgstSum)}` },
                isGst && { label: "SGST", value: `+ ${formatINR(sgstSum)}` },
                discount > 0 && { label: "Discount", value: `− ${formatINR(discount)}`, tone: "success" },
            ].filter(Boolean),
            grand: { label: "Total Amount", value: formatINR(grandTotal) },
        },
        amountInWords: amountInWords(grandTotal),
        note: { title: "Remark / Note", text: purchase.remark || DEFAULT_NOTE },
        terms: { title: "Terms & Verification", text: TERMS },
        closing: "Procurement & Supply Receipt",
        signatures: {
            left: { label: "Supplier's Signature", sub: supplierName },
            right: { label: "Authorized Receiver / Store", sub: `For ${BRAND.companyName}` },
        },
        fileName: `Purchase_Bill_${billNumber}`,
    };
};

export const downloadPurchaseInvoice = (purchase) => downloadInvoicePdf(buildPurchaseInvoice(purchase));
