/**
 * Display numbers issued by the server (see backend services/documentNumber.service.js):
 * SESB001 sale bills, SEPB001 purchase bills, SECUS001 customers, SEEMP001 employees.
 * Records that have not been numbered yet fall back to a short form of their database id.
 */
const shortId = (doc) => String(doc?._id || doc?.id || "").slice(-8).toUpperCase();

export const billNumber = (bill) => bill?.billNo || shortId(bill);

export const customerCode = (customer) => customer?.customerCode || "";

export const employeeCode = (employee) => employee?.employeeCode || "";
