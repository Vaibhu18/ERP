// Backend error codes that say nothing specific; callers show their own contextual title instead
const GENERIC_CODES = new Set(["ERROR", "INTERNAL_SERVER_ERROR", "SERVER_ERROR", "BAD_REQUEST"]);

// "ALREADY_PAID" → "Already paid"
const humanize = (code) => {
    const words = String(code).toLowerCase().replace(/_/g, " ").trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
};

/**
 * Turns an API error into toast text: { title, message }.
 * `title` is empty for generic codes, so use it as `toast.error(title || "Could not save bill", { description: message })`.
 */
export const errorFormatter = (err) => {
    // No response at all: offline, server down, CORS or timeout
    if (err?.request && !err?.response) {
        return {
            title: "Can't reach the server",
            message: "Check your internet connection and try again.",
        };
    }

    const data = err?.response?.data || {};
    const code = data.errorType;
    const title = code && !GENERIC_CODES.has(code) ? humanize(code) : "";
    const message = data.message || err?.message || "Something went wrong. Please try again.";
    return { title, message };
};
