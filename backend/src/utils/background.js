import { waitUntil } from "@vercel/functions";

/**
 * Runs `task` (a promise or an async function) after the response has been sent and never lets it throw
 * into the request. On Vercel a function is frozen once it responds, so the work is registered with
 * waitUntil to keep it alive until it finishes; on a normal server it is simply not awaited.
 */
export const runInBackground = (task, label = "Background task") => {
    const promise = (typeof task === "function" ? Promise.resolve().then(task) : Promise.resolve(task)).catch((error) =>
        console.error(`[${label}] failed:`, error?.message || error)
    );
    try {
        waitUntil(promise);
    } catch {
        // Not running on Vercel
    }
    return promise;
};
