export const extractErrorMessage = (err, defaultMessage) => {
    return (
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        defaultMessage
    );
};


export const DRIP_TYPES = [
    "16mm inline 9kg",
    "16mm inline 10kg",
    "16mm plane 11kg",
    "20mm inline 11kg",
    "20mm plane 13kg",
];

export const SHIFT_TYPES = ["Day", "Night"];


// A product with this much stock or less is flagged "Low Stock" (stock page and dashboard)
export const LOW_STOCK_THRESHOLD = 10;
