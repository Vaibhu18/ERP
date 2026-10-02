import ENV from "./env.js";

/**
 * Client branding for emails, read from .env so the same build can serve any client
 * (mirrors frontend/src/config/brand.js):
 *   CLIENT_NAME          Brand / trade name, e.g. Axentra
 *   CLIENT_COMPANY_NAME  Registered company name, e.g. Swara Enterprises (defaults to WEB_NAME)
 *   CLIENT_ADDRESS / CLIENT_PHONE / CLIENT_EMAIL / CLIENT_GSTIN   optional, printed on bills when set
 *   POWERED_BY           e.g. VCODE.DEV
 */
const companyName = ENV.CLIENT_COMPANY_NAME || ENV.WEB_NAME;

const BRAND = Object.freeze({
    name: ENV.CLIENT_NAME || companyName,
    companyName,
    address: ENV.CLIENT_ADDRESS,
    phone: ENV.CLIENT_PHONE,
    email: ENV.CLIENT_EMAIL,
    gstin: ENV.CLIENT_GSTIN,
    poweredBy: ENV.POWERED_BY,
});

export default BRAND;
