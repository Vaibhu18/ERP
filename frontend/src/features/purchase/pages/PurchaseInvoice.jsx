import { useMemo } from "react";
import { HiOutlineReceiptPercent } from "react-icons/hi2";
import InvoiceViewer from "@/components/documents/InvoiceViewer";
import { buildPurchaseInvoice } from "../utils/purchaseInvoice";

/** Purchase bill preview; the downloaded PDF is rendered from the same invoice object. */
export const PurchaseInvoice = ({ purchase, onClose }) => {
    const invoice = useMemo(() => buildPurchaseInvoice(purchase), [purchase]);
    if (!invoice) return null;
    return <InvoiceViewer invoice={invoice} heading="Purchase Bill" icon={HiOutlineReceiptPercent} onClose={onClose} />;
};

export default PurchaseInvoice;
