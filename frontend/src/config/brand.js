/**
 * Client branding, read from .env so the same build can serve any client.
 *   VITE_API_CLIENT_NAME     Brand / trade name shown in the app and on documents, e.g. Axentra
 *   VITE_API_COMPANY_NAME    Registered company name printed on PDFs (optional, defaults to the brand)
 *   VITE_API_CLIENT_ADDRESS  e.g. Mahila Society, Baramati, Maharashtra 413133
 *   VITE_API_CLIENT_PHONE    Contact number on invoices and slips (optional)
 *   VITE_API_CLIENT_EMAIL    Contact email on invoices and slips (optional)
 *   VITE_API_CLIENT_GSTIN    Company GSTIN on documents (optional)
 *   VITE_API_POWERED_BY      e.g. VCODE.DEV
 * Optional values left empty are simply not printed.
 */
const env = (key) => (import.meta.env[key] || "").trim();

export const BRAND = {
    name: env("VITE_API_CLIENT_NAME") || "Axentra",
    companyName: env("VITE_API_COMPANY_NAME") || env("VITE_API_CLIENT_NAME") || "Axentra",
    address: env("VITE_API_CLIENT_ADDRESS"),
    phone: env("VITE_API_CLIENT_PHONE"),
    email: env("VITE_API_CLIENT_EMAIL"),
    gstin: env("VITE_API_CLIENT_GSTIN"),
    poweredBy: env("VITE_API_POWERED_BY") || "VCODE.DEV",
};
