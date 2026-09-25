/**
 * Browser-safe mongoose shim.
 * Only exports `isValidObjectId` using a regex equivalent to mongoose's implementation.
 * Aliased via vite.config.js so validations/common.validation.js works without changes.
 */
export const isValidObjectId = (id) => {
    if (id == null) return false;
    const str = String(id).trim();
    return /^[a-f\d]{24}$/i.test(str);
};

export default { isValidObjectId };
