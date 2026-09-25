export const errorFormatter = (err) => {
    const title = err?.response?.data?.errorType || "ERROR";
    const message = err?.response?.data?.message || "Something went wrong";
    return { title, message }
}