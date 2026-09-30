import { downloadPdf, preloadPdf } from "./download";

/**
 * Invoice PDFs. Every invoice-like document (sale, purchase, …) is described by one plain
 * `invoice` object (see InvoiceDocument.jsx); the on-screen InvoicePreview renders the same object,
 * so the preview and the PDF always match.
 */
export const loadInvoiceDocument = () => import("./InvoiceDocument");

export const preloadInvoicePdf = () => preloadPdf(loadInvoiceDocument);

export const downloadInvoicePdf = (invoice) => downloadPdf(loadInvoiceDocument, { invoice }, invoice.fileName);
