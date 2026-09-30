/**
 * Client branding, read from .env so the same build can serve any client.
 *   VITE_API_CLIENT_NAME     e.g. Axentra
 *   VITE_API_CLIENT_ADDRESS  e.g. Mahila Society, Baramati, Maharashtra 413133
 *   VITE_API_POWERED_BY      e.g. VCODE.DEV
 */
export const BRAND = {
    name: import.meta.env.VITE_API_CLIENT_NAME || "Axentra",
    address: import.meta.env.VITE_API_CLIENT_ADDRESS || "",
    poweredBy: import.meta.env.VITE_API_POWERED_BY || "VCODE.DEV",
};
