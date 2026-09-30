/** "₹1,23,456.00" — Indian grouping, fixed decimals. */
export const formatINR = (value, decimals = 2) =>
    `₹${Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    })}`;
