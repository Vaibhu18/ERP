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

export const PurchaseInvoice = ({ purchase, onClose }) => {
    const invoiceRef = useRef(null);
    const [isDownloading, setIsDownloading] = useState(false);

    if (!purchase) return null;

    // Company profile from environment variables
    const clientName = import.meta.env.VITE_API_CLIENT_NAME || "Axentra";
    const clientAddress = import.meta.env.VITE_API_CLIENT_ADDRESS || "Mahila Society, Baramati, Maharashtra 413133";
    const clientPhone = import.meta.env.VITE_API_CLIENT_PHONE || "(+91) 98765 43210";
    const clientEmail = import.meta.env.VITE_API_CLIENT_EMAIL || "axentra@support.com";

    // Supplier / Customer details
    const customer = purchase.custId || {};
    const supplierName =
        customer.customerType === "Party"
            ? customer.companyName || customer.ownerName || "Supplier / Party"
            : customer.farmerName || customer.name || "Supplier / Farmer";
    const supplierAddress = customer.address || "Local Area, Baramati";
    const supplierContact = customer.contact || customer.phone || "";
    const supplierGstin = customer.gstin || "";

    // Items and pricing
    const products = purchase.products || [];
    const billType = purchase.billType || "Normal";
    const isGst = billType === "GST";

    const subTotalSum = products.reduce((sum, item) => {
        const amt = Number(item.amount) || 0;
        const rate = Number(item.rate) || 0;
        return sum + (Number(item.subTotal) || amt * rate);
    }, 0);

    const totalCgstSum = isGst
        ? products.reduce((sum, item) => {
            const itemSub = Number(item.subTotal) || (Number(item.amount) || 0) * (Number(item.rate) || 0);
            const rate = Number(item.cgst) || 0;
            return sum + (itemSub * rate) / 100;
        }, 0)
        : 0;

    const totalSgstSum = isGst
        ? products.reduce((sum, item) => {
            const itemSub = Number(item.subTotal) || (Number(item.amount) || 0) * (Number(item.rate) || 0);
            const rate = Number(item.sgst) || 0;
            return sum + (itemSub * rate) / 100;
        }, 0)
        : 0;

    const rawTotal = products.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    const discount = Number(purchase.discount || 0);
    const grandTotal = Number(purchase.totalAmount ?? Math.max(0, rawTotal - discount));
    const isPaid = Boolean(purchase.isPaid);
    const mode = purchase.transactionMode || "Cash";
    const billNumber = String(purchase._id || purchase.id || "").slice(-8).toUpperCase();

    // Settlement metadata
    const settlement = purchase.settlement || {};
    const customerPayableChange = Number(settlement.customerPayableChange || 0);
    const accountBalanceChange = Number(settlement.accountBalanceChange || 0);
    const accountPayableChange = Number(settlement.accountPayableChange || 0);

    const paidOutAmount = accountBalanceChange !== 0
        ? Math.abs(accountBalanceChange)
        : (isPaid ? grandTotal : 0);

    const balanceDue = (customerPayableChange > 0 || accountPayableChange > 0)
        ? (customerPayableChange || accountPayableChange)
        : (!isPaid ? grandTotal : 0);

    // Formatted date
    const formattedDate = purchase.date
        ? new Date(purchase.date).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
        })
        : new Date().toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
        });

    const handlePrint = () => {
        window.print();
    };

    const handleDownloadPdf = async () => {
        if (!invoiceRef.current) return;
        setIsDownloading(true);
        try {
            const element = invoiceRef.current;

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

            const img = new Image();
            img.src = dataUrl;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });

            const imgHeight = (img.height * pdfWidth) / img.width;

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

            pdf.save(`Purchase_Bill_${billNumber}.pdf`);
            toast.success("Purchase bill PDF downloaded successfully!");
        } catch (error) {
            console.error("PDF generation failed:", error);
            toast.error("PDF download failed. Please use Print Bill > Save as PDF.");
        } finally {
            setIsDownloading(false);
        }
    };

    const handleCopyId = () => {
        navigator.clipboard.writeText(billNumber);
        toast.success(`Purchase Bill #${billNumber} copied to clipboard!`);
    };

    return (
        <div className="flex flex-col h-[90vh] max-h-[90vh] bg-slate-100 dark:bg-slate-900 rounded-2xl border border-border shadow-2xl overflow-hidden w-full mx-auto">
            {/* Embedded Print CSS */}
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
                    #purchase-invoice-a4, #purchase-invoice-a4 * {
                        visibility: visible;
                    }
                    #purchase-invoice-a4 {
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

            {/* Top Toolbar */}
            <div className="flex items-center justify-between px-6 py-3.5 bg-white dark:bg-slate-800 border-b border-border z-10 shrink-0 print-hide">
                <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-lg bg-[#534685]/15 text-[#534685] dark:text-[#a594e0] flex items-center justify-center font-bold">
                        <HiOutlineReceiptPercent className="size-5" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-foreground">Purchase Bill</h3>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isGst ? "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}>
                                {billType}
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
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

            {/* Scrollable Preview Area */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 bg-slate-200/60 dark:bg-slate-950 flex justify-center items-start">
                <div
                    ref={invoiceRef}
                    id="purchase-invoice-a4"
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
                                    <p className="font-bold text-slate-800">Billed To (Company)</p>
                                    <p className="max-w-[240px] leading-relaxed text-slate-600">{clientAddress}</p>
                                    <p className="text-slate-700 font-medium pt-0.5">{clientPhone}</p>
                                </div>
                            </div>

                            {/* Right: Invoice Title, Date & Supplier */}
                            <div className="text-right space-y-3">
                                <div className="space-y-0.5">
                                    <h2
                                        className="text-3xl sm:text-3xl font-black text-[#534685] tracking-wider uppercase"
                                        style={{ color: "#534685" }}
                                    >
                                        {isGst ? "PURCHASE TAX INVOICE" : "PURCHASE BILL"}
                                    </h2>
                                    <p className="text-xs font-semibold text-slate-700">{formattedDate}</p>
                                    <p className="text-[11px] text-slate-500">Bill #{billNumber} • Type: {billType}</p>
                                </div>

                                <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                                    <p className="font-bold text-slate-800">Supplier / Vendor :</p>
                                    <p className="font-bold text-slate-900 text-sm">{supplierName}</p>
                                    <p className="max-w-[240px] ml-auto leading-relaxed text-slate-600">{supplierAddress}</p>
                                    {supplierContact && (
                                        <p className="text-slate-700 font-medium pt-0.5">{supplierContact}</p>
                                    )}
                                    {supplierGstin && (
                                        <p className="text-slate-700 font-semibold pt-0.5">GSTIN: {supplierGstin}</p>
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
                                        <th className="py-2 px-3 sm:px-4 font-semibold text-center w-16 sm:w-20">
                                            Qty / Units
                                        </th>
                                        <th className="py-2 px-3 sm:px-4 font-semibold text-right w-20 sm:w-24">
                                            Rate (₹)
                                        </th>
                                        <th className="py-2 px-3 sm:px-4 font-semibold text-right w-20 sm:w-24">
                                            Subtotal
                                        </th>
                                        {isGst && (
                                            <>
                                                <th className="py-2 px-2 font-semibold text-right w-16 sm:w-20">
                                                    CGST
                                                </th>
                                                <th className="py-2 px-2 font-semibold text-right w-16 sm:w-20">
                                                    SGST
                                                </th>
                                            </>
                                        )}
                                        <th className="py-2 px-3 sm:px-4 rounded-r-md font-semibold text-right w-24 sm:w-28">
                                            Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="text-xs">
                                    {products.map((item, index) => {
                                        const prodName = item.productName || "Purchase Item";
                                        const qty = Number(item.amount || 0);
                                        const rate = Number(item.rate || 0);
                                        const subTotal = Number(item.subTotal) || Number((qty * rate).toFixed(2));
                                        const cgstRate = Number(item.cgst) || 0;
                                        const sgstRate = Number(item.sgst) || 0;
                                        const cgstAmount = isGst ? (subTotal * cgstRate) / 100 : 0;
                                        const sgstAmount = isGst ? (subTotal * sgstRate) / 100 : 0;
                                        const totalVal = Number(item.total) || Number((subTotal + cgstAmount + sgstAmount).toFixed(2));

                                        return (
                                            <tr key={index} className="border-b border-slate-200">
                                                <td className="py-2.5 px-3 sm:px-4">
                                                    <div className="font-bold text-slate-800 text-sm leading-snug">
                                                        {prodName}
                                                    </div>
                                                </td>
                                                <td className="py-2.5 px-3 sm:px-4 text-center font-medium text-slate-700 whitespace-nowrap">
                                                    {qty}
                                                </td>
                                                <td className="py-2.5 px-3 sm:px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                                                    ₹ {rate.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2.5 px-3 sm:px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                                                    ₹ {subTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>
                                                {isGst && (
                                                    <>
                                                        <td className="py-2.5 px-2 text-right text-slate-600 whitespace-nowrap text-[11px]">
                                                            <div>{cgstRate}%</div>
                                                            <div className="text-[10px] text-slate-500">₹{cgstAmount.toFixed(2)}</div>
                                                        </td>
                                                        <td className="py-2.5 px-2 text-right text-slate-600 whitespace-nowrap text-[11px]">
                                                            <div>{sgstRate}%</div>
                                                            <div className="text-[10px] text-slate-500">₹{sgstAmount.toFixed(2)}</div>
                                                        </td>
                                                    </>
                                                )}
                                                <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                                                    ₹ {totalVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* 3. Notes & Total Due Box */}
                        <div className="flex justify-between items-start pt-2 gap-6 sm:gap-8">
                            {/* Left: Notes */}
                            <div className="space-y-4 max-w-sm">
                                <div className="text-xs text-slate-600">
                                    <p className="font-bold text-slate-800">Remark / Note:</p>
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                                        {purchase.remark || "Purchased raw materials / items verified for quality and accepted."}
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
                                        Procurement & Supply Receipt
                                    </h4>
                                </div>
                            </div>

                            {/* Right: Subtotal, Taxes, Discount & Total Due Box */}
                            <div className="w-60 sm:w-72 space-y-1.5 text-xs">
                                <div className="flex justify-between items-center text-slate-700">
                                    <span className="font-bold">ITEM SUBTOTAL :</span>
                                    <span className="font-semibold text-slate-900">
                                        ₹ {subTotalSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>

                                {isGst && (
                                    <>
                                        <div className="flex justify-between items-center text-slate-600 text-[11px]">
                                            <span>CGST TOTAL :</span>
                                            <span className="font-medium">
                                                +₹ {totalCgstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center text-slate-600 text-[11px]">
                                            <span>SGST TOTAL :</span>
                                            <span className="font-medium">
                                                +₹ {totalSgstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    </>
                                )}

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
                                    <span className="font-bold text-xs uppercase tracking-wider">TOTAL AMOUNT :</span>
                                    <span className="font-black text-sm sm:text-base tracking-tight">
                                        ₹ {grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Footer Section */}
                    <div className="border-t border-slate-200 pt-4 mt-6 space-y-4">
                        <div className="grid grid-cols-3 gap-4 sm:gap-6 text-[11px] text-slate-600">
                            {/* Column 1: Questions? */}
                            <div className="space-y-1">
                                <h5 className="font-bold text-slate-800 text-xs">Procurement Contact</h5>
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

                            {/* Column 2: Payment & Settlement */}
                            <div className="space-y-1">
                                <h5 className="font-bold text-slate-800 text-xs">Payment & Settlement :</h5>
                                <div className="space-y-0.5">
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-16">Status :</span>
                                        <span className={isPaid ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                                            {isPaid ? `PAID (${mode})` : "UNPAID / PAYABLE"}
                                        </span>
                                    </p>
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-16">Paid Out :</span>
                                        <span className="font-medium text-slate-800">
                                            ₹ {paidOutAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </p>
                                    <p className="flex items-center gap-1">
                                        <span className="font-semibold text-slate-700 w-16">Payable :</span>
                                        <span className="font-medium text-slate-800">
                                            ₹ {balanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </p>
                                </div>
                            </div>

                            {/* Column 3: Terms & Verification */}
                            <div className="space-y-1">
                                <h5 className="font-bold text-slate-800 text-xs">Terms & Verification:</h5>
                                <p className="leading-relaxed text-slate-500 text-[10px]">
                                    All goods received and verified against supplier delivery note. Payment settlement processed in accordance with procurement terms.
                                </p>
                            </div>
                        </div>

                        {/* Authorized Signatory Line */}
                        <div className="flex justify-between items-end pt-1 text-xs">
                            <div className="text-[10px] text-slate-400">
                                Recorded via {clientName} ERP Procurement System
                            </div>
                            <div className="text-right">
                                <div className="w-36 border-b border-slate-300 ml-auto pb-4" />
                                <p className="font-bold text-slate-800 text-xs mt-1">Authorized Receiver / Store</p>
                                <p className="text-[10px] text-slate-500">For {clientName}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PurchaseInvoice;
