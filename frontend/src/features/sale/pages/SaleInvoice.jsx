import React, { useRef, useState } from "react";
import {
    HiOutlinePrinter,
    HiOutlineArrowDownTray,
    HiOutlineXMark,
    HiOutlineReceiptPercent,
    HiOutlineDocumentDuplicate,
} from "react-icons/hi2";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { toPng } from "html-to-image";
import jsPDF from "jspdf";
import companyLogo from "@/assets/logo.jpg";

/**
 * Converts a number to English words for invoice grand total.
 */
function numberToWords(num) {
    if (!num || isNaN(num)) return "Zero Rupees Only";
    const a = [
        "", "One ", "Two ", "Three ", "Four ", "Five ", "Six ", "Seven ", "Eight ", "Nine ",
        "Ten ", "Eleven ", "Twelve ", "Thirteen ", "Fourteen ", "Fifteen ", "Sixteen ",
        "Seventeen ", "Eighteen ", "Nineteen ",
    ];
    const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

    const formatChunk = (n) => {
        let str = "";
        if (n >= 100) {
            str += a[Math.floor(n / 100)] + "Hundred ";
            n %= 100;
        }
        if (n >= 20) {
            str += b[Math.floor(n / 10)] + " ";
            n %= 10;
        }
        if (n > 0) {
            str += a[n];
        }
        return str;
    };

    let integerPart = Math.floor(num);
    let decimalPart = Math.round((num - integerPart) * 100);

    if (integerPart === 0 && decimalPart === 0) return "Zero Rupees Only";

    let words = "";
    if (integerPart >= 10000000) {
        words += formatChunk(Math.floor(integerPart / 10000000)) + "Crore ";
        integerPart %= 10000000;
    }
    if (integerPart >= 100000) {
        words += formatChunk(Math.floor(integerPart / 100000)) + "Lakh ";
        integerPart %= 100000;
    }
    if (integerPart >= 1000) {
        words += formatChunk(Math.floor(integerPart / 1000)) + "Thousand ";
        integerPart %= 1000;
    }
    if (integerPart > 0) {
        words += formatChunk(integerPart);
    }

    words = words.trim() + " Rupees";

    if (decimalPart > 0) {
        words += " and " + formatChunk(decimalPart).trim() + " Paise";
    }

    return words + " Only";
}

export const SaleInvoice = ({ sell, onClose }) => {
    const invoiceRef = useRef(null);
    const [isDownloading, setIsDownloading] = useState(false);

    if (!sell) return null;

    // Company profile from environment variables
    const clientName = import.meta.env.VITE_API_CLIENT_NAME || "Axentra";
    const clientAddress = import.meta.env.VITE_API_CLIENT_ADDRESS || "Mahila Society, Baramati, Maharashtra 413133";
    const clientPhone = import.meta.env.VITE_API_CLIENT_PHONE || "(+91) 98765 43210";
    const clientEmail = import.meta.env.VITE_API_CLIENT_EMAIL || "axentra@support.com";

    // Customer details
    const customer = sell.custId || {};
    const customerName =
        customer.customerType === "Party"
            ? customer.companyName || customer.ownerName || "Party Client"
            : customer.farmerName || customer.name || "Customer Client";
    const customerAddress = customer.address || "Local Area, Baramati";
    const customerContact = customer.contact || customer.phone || "";

    // Items and pricing
    const products = sell.products || [];
    const rawTotal = products.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const discount = Number(sell.discount || 0);
    const grandTotal = Number(sell.totalAmount ?? Math.max(0, rawTotal - discount));
    const isPaid = Boolean(sell.isPaid);
    const mode = sell.transactionMode || "Cash";
    const billNumber = String(sell._id || sell.id || "").slice(-8).toUpperCase();

    // Settlement metadata
    const settlement = sell.settlement || {};
    const customerReceivableChange = Number(settlement.customerReceivableChange || 0);
    const accountBalanceChange = Number(settlement.accountBalanceChange || 0);
    const accountReceivableChange = Number(settlement.accountReceivableChange || 0);
    const customerPayableChange = Number(settlement.customerPayableChange || 0);

    const receivedAmount = accountBalanceChange > 0
        ? accountBalanceChange
        : (isPaid ? grandTotal : 0);

    const balanceDue = (customerReceivableChange > 0 || accountReceivableChange > 0)
        ? (customerReceivableChange || accountReceivableChange)
        : (!isPaid ? grandTotal : 0);

    // Formatted date matching design: e.g. "December 26, 2020"
    const formattedDate = sell.date
        ? new Date(sell.date).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
        })
        : new Date().toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
        });

    // Native browser print with scoped single-page A4 styles
    const handlePrint = () => {
        window.print();
    };

    // Pixel-perfect PDF generation from DOM using html-to-image
    const handleDownloadPdf = async () => {
        if (!invoiceRef.current) return;
        setIsDownloading(true);
        try {
            const element = invoiceRef.current;

            // Generate crisp PNG without crashing on Tailwind v4 oklch colors
            const dataUrl = await toPng(element, {
                quality: 0.98,
                pixelRatio: 2,
                backgroundColor: "#ffffff",
                cacheBust: true,
                skipFonts: true,
            });

            const pdf = new jsPDF({
                orientation: "portrait",
                unit: "mm",
                format: "a4",
            });

            const pdfWidth = 210;
            const pdfHeight = 297;

            // Load generated image to preserve exact aspect ratio
            const img = new Image();
            img.src = dataUrl;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });

            const imgHeight = (img.height * pdfWidth) / img.width;

            // Fit into single A4 page if within standard height
            if (imgHeight <= pdfHeight) {
                pdf.addImage(dataUrl, "PNG", 0, 0, pdfWidth, imgHeight, undefined, "FAST");
            } else {
                let heightLeft = imgHeight;
                let position = 0;

                pdf.addImage(dataUrl, "PNG", 0, position, pdfWidth, imgHeight, undefined, "FAST");
                heightLeft -= pdfHeight;

                while (heightLeft > 0) {
                    position = heightLeft - imgHeight;
                    pdf.addPage();
                    pdf.addImage(dataUrl, "PNG", 0, position, pdfWidth, imgHeight, undefined, "FAST");
                    heightLeft -= pdfHeight;
                }
            }

            pdf.save(`Sale_Invoice_${billNumber}.pdf`);
            toast.success("Invoice PDF downloaded successfully!");
        } catch (error) {
            console.error("PDF generation failed:", error);
            // Fallback: If canvas conversion failed, prompt user to use Print -> Save as PDF
            toast.error("PDF download failed. Please use Print Bill > Save as PDF.");
        } finally {
            setIsDownloading(false);
        }
    };

    const handleCopyId = () => {
        navigator.clipboard.writeText(billNumber);
        toast.success(`Bill ID #${billNumber} copied to clipboard!`);
    };

    return (
        <div className="flex flex-col h-[90vh] max-h-[90vh] bg-slate-100 dark:bg-slate-900 rounded-2xl border border-border shadow-2xl overflow-hidden w-full mx-auto">
            {/* Embedded Print CSS to guarantee exact 1-page A4 print and purple background retention */}
            <style>{`
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 8mm 10mm;
                    }
                    *, *:before, *:after {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        color-adjust: exact !important;
                    }
                    html, body {
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        width: 100% !important;
                        height: auto !important;
                        overflow: visible !important;
                    }
                    body * {
                        visibility: hidden;
                    }
                    #invoice-a4-page, #invoice-a4-page * {
                        visibility: visible;
                    }
                    #invoice-a4-page {
                        position: absolute !important;
                        left: 0 !important;
                        top: 0 !important;
                        width: 100% !important;
                        max-width: 190mm !important;
                        min-height: auto !important;
                        height: auto !important;
                        margin: 0 auto !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                        border: none !important;
                        background-color: #ffffff !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    .print-hide {
                        display: none !important;
                    }
                }
            `}</style>

            {/* Top Toolbar (Hidden during print) */}
            <div className="flex items-center justify-between px-6 py-3.5 bg-white dark:bg-slate-800 border-b border-border z-10 shrink-0 print-hide">
                <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-lg bg-[#534685]/15 text-[#534685] dark:text-[#a594e0] flex items-center justify-center font-bold">
                        <HiOutlineReceiptPercent className="size-5" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-foreground">Sale Invoice</h3>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <span>Bill #{billNumber}</span>
                            <button
                                type="button"
                                onClick={handleCopyId}
                                className="text-muted-foreground hover:text-foreground cursor-pointer"
                                title="Copy Bill ID"
                            >
                                <HiOutlineDocumentDuplicate className="size-3.5 inline" />
                            </button>
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isDownloading}
                        onClick={handleDownloadPdf}
                        className="h-8 text-xs gap-1.5 cursor-pointer font-medium border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                        {isDownloading ? (
                            <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                            <HiOutlineArrowDownTray className="size-3.5 text-[#534685]" />
                        )}
                        <span>{isDownloading ? "Generating PDF..." : "Download pdf"}</span>
                    </Button>

                    <Button
                        type="button"
                        size="sm"
                        onClick={handlePrint}
                        className="h-8 text-xs gap-1.5 bg-[#534685] hover:bg-[#43376e] text-white cursor-pointer font-medium shadow-sm transition-colors"
                        style={{
                            backgroundColor: "#534685",
                        }}
                    >
                        <HiOutlinePrinter className="size-3.5" />
                        <span>Print Bill</span>
                    </Button>

                    {onClose && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onClose}
                            className="size-8 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                            <HiOutlineXMark className="size-4" />
                        </Button>
                    )}
                </div>
            </div>

            {/* Scrollable Preview Area (Full responsive width, centers paper) */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 bg-slate-200/60 dark:bg-slate-950 flex justify-center items-start">
                {/* A4 Sheet Container: Responsive max-w-[794px] to perfectly fit on screen and match A4 (210mm) */}
                <div
                    ref={invoiceRef}
                    id="invoice-a4-page"
                    className="w-full max-w-[794px] min-h-[960px] bg-white text-slate-800 shadow-xl rounded-sm p-6 sm:p-10 border border-slate-200/80 flex flex-col justify-between select-text"
                    style={{
                        fontFamily: "'Inter Variable', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                        colorScheme: "light",
                    }}
                >
                    {/* Top Content Block */}
                    <div className="space-y-5">
                        {/* 1. Header Section */}
                        <div className="flex justify-between items-start">
                            {/* Left: Brand Logo & Office Address */}
                            <div className="space-y-3">
                                <div className="space-y-1.5">
                                    <img
                                        src={companyLogo}
                                        alt={clientName}
                                        className="h-12 sm:h-14 w-auto object-contain"
                                    />
                                    <h1
                                        className="text-2xl font-bold tracking-tight text-[#534685]"
                                        style={{ color: "#534685" }}
                                    >
                                        {clientName}
                                    </h1>
                                </div>

                                <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                                    <p className="font-bold text-slate-800">Office Address</p>
                                    <p className="max-w-[240px] leading-relaxed text-slate-600">{clientAddress}</p>
                                    <p className="text-slate-700 font-medium pt-0.5">{clientPhone}</p>
                                </div>
                            </div>

                            {/* Right: Invoice Title, Date & Bill To */}
                            <div className="text-right space-y-3">
                                <div className="space-y-0.5">
                                    <h2
                                        className="text-3xl sm:text-3xl font-black text-[#534685] tracking-wider uppercase"
                                        style={{ color: "#534685" }}
                                    >
                                        Sale INVOICE
                                    </h2>
                                    <p className="text-xs font-semibold text-slate-700">{formattedDate}</p>
                                    <p className="text-[11px] text-slate-500">Bill #{billNumber}</p>
                                </div>

                                <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                                    <p className="font-bold text-slate-800">To :</p>
                                    <p className="font-bold text-slate-900 text-sm">{customerName}</p>
                                    <p className="max-w-[240px] ml-auto leading-relaxed text-slate-600">{customerAddress}</p>
                                    {customerContact && (
                                        <p className="text-slate-700 font-medium pt-0.5">{customerContact}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* 2. Items Description Table */}
                        <div className="pt-1">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr
                                        className="text-white text-xs font-semibold"
                                        style={{
                                            backgroundColor: "#534685",
                                            boxShadow: "inset 0 0 0 1000px #534685",
                                            WebkitPrintColorAdjust: "exact",
                                            printColorAdjust: "exact",
                                        }}
                                    >
                                        <th className="py-2 px-3 sm:px-4 rounded-l-md font-semibold text-left">
                                            Items Description
                                        </th>
                                        <th className="py-2 px-3 sm:px-4 font-semibold text-right w-24 sm:w-28">
                                            Unit Price
                                        </th>
                                        <th className="py-2 px-3 sm:px-4 font-semibold text-center w-20 sm:w-24">
                                            Qnt
                                        </th>
                                        <th className="py-2 px-3 sm:px-4 rounded-r-md font-semibold text-right w-24 sm:w-28">
                                            Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="text-xs">
                                    {products.map((item, index) => {
                                        const prodName = item.productId?.name || item.productName || "Product Item";
                                        const isQty = item.unit === "QTY";
                                        const amountDisplay = isQty
                                            ? `${item.quantity || 0}`
                                            : `${Number(item.weight || 0).toFixed(2)}`;
                                        const unitText = item.unit || "Unit";
                                        const unitPrice = Number(item.rate || 0);
                                        const totalVal = Number(item.total || 0);

                                        return (
                                            <tr key={index} className="border-b border-slate-200">
                                                <td className="py-2.5 px-3 sm:px-4">
                                                    <div className="font-bold text-slate-800 text-sm leading-snug">
                                                        {prodName}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                                        Unit: {unitText}
                                                        {item.productId?.category ? ` • ${item.productId.category}` : ""}
                                                    </div>
                                                </td>
                                                <td className="py-2.5 px-3 sm:px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                                                    ₹ {unitPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2.5 px-3 sm:px-4 text-center font-medium text-slate-700 whitespace-nowrap">
                                                    {amountDisplay}
                                                </td>
                                                <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                                                    ₹ {totalVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* 3. Notes, Thank You & Total Due Calculation */}
                        <div className="flex justify-between items-start pt-2 gap-6 sm:gap-8">
                            {/* Left: Note & Thank you for your Business */}
                            <div className="space-y-4 max-w-sm">
                                <div className="text-xs text-slate-600">
                                    <p className="font-bold text-slate-800">Note:</p>
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                                        {sell.remark || "Goods sold are subject to realization of payment. Thank you for your continued partnership and trust."}
                                    </p>
                                    <p className="text-[10px] text-slate-500 italic mt-1.5">
                                        Amount in Words: {numberToWords(grandTotal)}
                                    </p>
                                </div>

                                <div>
                                    <h4
                                        className="text-base sm:text-lg font-bold text-[#534685]"
                                        style={{ color: "#534685" }}
                                    >
                                        Thank you for your Business
                                    </h4>
                                </div>
                            </div>

                            {/* Right: Subtotal, Discount & Total Due Box */}
                            <div className="w-56 sm:w-64 space-y-1.5 text-xs">
                                <div className="flex justify-between items-center text-slate-700">
                                    <span className="font-bold">SUBTOTAL :</span>
                                    <span className="font-semibold text-slate-900">
                                        ₹ {rawTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>

                                {discount > 0 && (
                                    <div className="flex justify-between items-center text-slate-700">
                                        <span className="font-bold">DISCOUNT :</span>
                                        <span className="font-semibold text-emerald-600">
                                            -₹ {discount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                )}

                                {/* TOTAL DUE Purple Banner */}
                                <div
                                    className="text-white px-3 sm:px-4 py-2.5 rounded-md flex justify-between items-center shadow-sm mt-1"
                                    style={{
                                        backgroundColor: "#534685",
                                        boxShadow: "inset 0 0 0 1000px #534685",
                                        WebkitPrintColorAdjust: "exact",
                                        printColorAdjust: "exact",
                                    }}
                                >
                                    <span className="font-bold text-xs uppercase tracking-wider">TOTAL DUE :</span>
                                    <span className="font-black text-sm sm:text-base tracking-tight">
                                        ₹ {grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Footer Section (3 Columns matching design) */}
                    <div className="border-t border-slate-200 pt-4 mt-6 space-y-4">
                        <div className="grid grid-cols-3 gap-4 sm:gap-6 text-[11px] text-slate-600">
                            {/* Column 1: Questions? */}
                            <div className="space-y-1">
                                <h5 className="font-bold text-slate-800 text-xs">Questions?</h5>
                                <div className="space-y-0.5">
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-14">Email :</span>
                                        <span className="text-slate-600 truncate">{clientEmail}</span>
                                    </p>
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-14">Call :</span>
                                        <span className="text-slate-600 truncate">{clientPhone}</span>
                                    </p>
                                </div>
                            </div>

                            {/* Column 2: Payment Info & Settlement */}
                            <div className="space-y-1">
                                <h5 className="font-bold text-slate-800 text-xs">Payment & Settlement :</h5>
                                <div className="space-y-0.5">
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-16">Status :</span>
                                        <span className={isPaid ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                                            {isPaid ? `PAID (${mode})` : "UNPAID / CREDIT"}
                                        </span>
                                    </p>
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-16">Received :</span>
                                        <span className="font-medium text-slate-800">
                                            ₹ {receivedAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </p>
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-16">Ledger Due :</span>
                                        <span className="font-medium text-slate-800">
                                            ₹ {balanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </p>
                                    {customerPayableChange < 0 && (
                                        <p className="flex items-center gap-1 text-blue-600">
                                            <span className="font-semibold w-16">Adv. Adj :</span>
                                            <span>₹ {Math.abs(customerPayableChange).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Column 3: Terms & Conditions/Note */}
                            <div className="space-y-1">
                                <h5 className="font-bold text-slate-800 text-xs">Terms & Conditions/Note:</h5>
                                <p className="leading-relaxed text-slate-500 text-[10px]">
                                    Goods once sold will not be returned or exchanged. Subject to local jurisdiction. Payment due according to mutually agreed settlement schedule.
                                </p>
                            </div>
                        </div>

                        {/* Authorized Signatory Line */}
                        <div className="flex justify-between items-end pt-1 text-xs">
                            <div className="text-[10px] text-slate-400">
                                Generated via {clientName} ERP System
                            </div>
                            <div className="text-right">
                                <div className="w-36 border-b border-slate-300 ml-auto pb-4" />
                                <p className="font-bold text-slate-800 text-xs mt-1">Authorized Signatory</p>
                                <p className="text-[10px] text-slate-500">For {clientName}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SaleInvoice;
