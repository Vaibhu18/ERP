import { createElement } from "react";

/**
 * PDF generation entry point. The PDF engine, fonts and document templates are loaded on demand,
 * so none of them are in the main bundle.
 *
 *   await downloadPdf(() => import("./SalarySlipDocument"), { slip }, "Salary_Slip.pdf");
 *
 * `loadDocument` must resolve to a module whose default export is a react-pdf <Document> component.
 */

const loadEngine = () => Promise.all([import("@react-pdf/renderer"), import("./fonts")]);

/** Start fetching the engine and a template in the background (e.g. when a preview opens). */
export const preloadPdf = (loadDocument) => {
    loadEngine().catch(() => {});
    loadDocument?.().catch(() => {});
};

/** Keeps file names portable across Windows, macOS, Android and iOS. */
export const safeFileName = (name) =>
    String(name || "document")
        .replace(/[^\w.-]+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^_|_$/g, "");

const saveBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Mobile browsers read the blob asynchronously; revoke well after the download starts
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/** Renders the document to a PDF Blob. */
export const renderPdf = async (loadDocument, props) => {
    const [[{ pdf }, { registerPdfFonts }], { default: PdfDocument }] = await Promise.all([
        loadEngine(),
        loadDocument(),
    ]);
    registerPdfFonts();
    return pdf(createElement(PdfDocument, props)).toBlob();
};

/** Renders the document and downloads it as `fileName` (.pdf is appended when missing). */
export const downloadPdf = async (loadDocument, props, fileName) => {
    const blob = await renderPdf(loadDocument, props);
    const name = safeFileName(fileName);
    saveBlob(blob, name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`);
};
