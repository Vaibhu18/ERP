import bcrypt from "bcryptjs"
import ENV from "../config/env.js";

export async function hashPassword(password) {
    const passwordWithPepper = `${password}${ENV.BCRYPT_SECRET_PEPPER}`;
    const salt = await bcrypt.genSalt(ENV.BCRYPT_SALT_ROUNDS);
    return bcrypt.hash(passwordWithPepper, salt);
}


export async function validatePassword(password, hashedPassword) {
    const passwordWithPepper = `${password}${ENV.BCRYPT_SECRET_PEPPER}`;
    return await bcrypt.compare(passwordWithPepper, hashedPassword)
}