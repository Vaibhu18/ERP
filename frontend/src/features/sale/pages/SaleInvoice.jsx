import { useMemo } from "react";
import { HiOutlineReceiptPercent } from "react-icons/hi2";
import InvoiceViewer from "@/components/documents/InvoiceViewer";
import { buildSaleInvoice } from "../utils/saleInvoice";

/** Sale bill preview; the downloaded PDF is rendered from the same invoice object. */
export const SaleInvoice = ({ sell, onClose }) => {
    const invoice = useMemo(() => buildSaleInvoice(sell), [sell]);
    if (!invoice) return null;
    return <InvoiceViewer invoice={invoice} heading="Sale Invoice" icon={HiOutlineReceiptPercent} onClose={onClose} />;
};

export default SaleInvoice;
