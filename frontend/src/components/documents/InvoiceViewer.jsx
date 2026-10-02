import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CgSpinner } from "react-icons/cg";
import { HiOutlineArrowDownTray, HiOutlineDocumentDuplicate, HiOutlinePrinter, HiOutlineXMark } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import { downloadInvoicePdf, preloadInvoicePdf } from "@/lib/pdf/invoice";
import InvoicePreview from "./InvoicePreview";
import ScaledSheet from "./ScaledSheet";

const SHEET_ID = "invoice-print-sheet";

// Print only the sheet, at real A4 size (undo the fit-to-screen scale and the dialog's centring transform)
const PRINT_CSS = `
@media print {
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; height: auto !important; overflow: visible !important; }
    body > *:not([role="dialog"]) { display: none !important; }
    [role="dialog"]:has(#${SHEET_ID}) { position: absolute !important; inset: 0 auto auto 0 !important; transform: none !important; translate: none !important; scale: none !important; animation: none !important; width: 210mm !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; display: block !important; }
    [data-invoice-viewer] { display: block !important; height: auto !important; max-height: none !important; overflow: visible !important; border: 0 !important; border-radius: 0 !important; background: transparent !important; box-shadow: none !important; }
    [data-invoice-viewer-toolbar] { display: none !important; }
    [data-invoice-viewer-body] { display: block !important; height: auto !important; max-height: none !important; overflow: visible !important; padding: 0 !important; background: transparent !important; }
    [data-sheet-frame] { width: auto !important; height: auto !important; }
    [data-sheet-scaled] { transform: none !important; }
    #${SHEET_ID} { position: absolute !important; left: 0 !important; top: 0 !important; width: 210mm !important; min-height: 297mm !important; box-shadow: none !important; }
    #${SHEET_ID} * { print-color-adjust: exact !important; -webkit-print-color-adjust: exact !important; }
}
`;

/**
 * Invoice modal body: toolbar (copy number, download PDF, print, close) and the A4 preview.
 * `invoice` is the object from a builder such as buildSaleInvoice(); the PDF uses the same object.
 */
const InvoiceViewer = ({ invoice, heading, icon: Icon, onClose }) => {
    const [isDownloading, setIsDownloading] = useState(false);

    useEffect(() => {
        preloadInvoicePdf();
    }, []);

    const handleDownload = async () => {
        setIsDownloading(true);
        try {
            await downloadInvoicePdf(invoice);
            toast.success(`${heading} PDF downloaded`);
        } catch (error) {
            console.error("PDF generation failed:", error);
            toast.error("PDF download failed", { description: "Please try again, or use Print > Save as PDF." });
        } finally {
            setIsDownloading(false);
        }
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(invoice.number);
            toast.success(`Bill #${invoice.number} copied`);
        } catch {
            toast.error("Could not copy the bill number");
        }
    };

    return (
        <div
            data-invoice-viewer
            className="flex h-[90vh] max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        >
            <style>{PRINT_CSS}</style>

            <div data-invoice-viewer-toolbar className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-3 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                    {Icon && (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Icon className="size-4.5" />
                        </span>
                    )}
                    <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-foreground">{heading}</h3>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span className="truncate">Bill #{invoice.number}</span>
                            <button
                                type="button"
                                onClick={handleCopy}
                                className="cursor-pointer rounded p-0.5 hover:text-foreground"
                                title="Copy bill number"
                                aria-label="Copy bill number"
                            >
                                <HiOutlineDocumentDuplicate className="size-3.5" />
                            </button>
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDownload}
                        disabled={isDownloading}
                        className="cursor-pointer"
                        title="Download PDF"
                    >
                        {isDownloading ? <CgSpinner className="size-4 animate-spin" /> : <HiOutlineArrowDownTray className="size-4" />}
                        <span className="hidden sm:inline">{isDownloading ? "Preparing..." : "Download PDF"}</span>
                    </Button>
                    <Button type="button" size="sm" onClick={() => window.print()} className="cursor-pointer" title="Print">
                        <HiOutlinePrinter className="size-4" />
                        <span className="hidden sm:inline">Print</span>
                    </Button>
                    {onClose && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onClose}
                            className="size-8 cursor-pointer text-muted-foreground hover:text-foreground"
                            aria-label="Close"
                        >
                            <HiOutlineXMark className="size-4" />
                        </Button>
                    )}
                </div>
            </div>

            <div data-invoice-viewer-body className="flex-1 overflow-y-auto bg-muted/60 p-2 sm:p-6 dark:bg-black/40">
                <ScaledSheet className="[&_article]:shadow-lg">
                    <InvoicePreview invoice={invoice} id={SHEET_ID} />
                </ScaledSheet>
            </div>
        </div>
    );
};

export default InvoiceViewer;
