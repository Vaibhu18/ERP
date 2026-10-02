import cron from "cron";
import http from "http";
import https from "https";
import ENV from "./env.js";
import { sendDailySummaryEmail } from "../services/email.service.js";

const client = ENV.API_URL && ENV.API_URL.startsWith("https") ? https : http;

// 1. Keep-alive ping job (every 14 minutes)
const pingJob = new cron.CronJob("*/14 * * * *", () => {
    if (!ENV.API_URL) return;
    client
        .get(ENV.API_URL, (res) => {
            if (res.statusCode >= 200 && res.statusCode < 300) {
                // Ping succeeded
            } else {
                console.log("[PingJob] Status code:", res.statusCode);
            }
            res.resume();
        })
        .on("error", (error) => {
            console.error("[PingJob] Error while sending ping:", error.message);
        });
});

// 2. Daily summary email (default 6:00 PM IST). Runs only where this process stays alive;
//    on Vercel the same email is sent by Vercel Cron through /api/v1/cron/daily-summary.
const dailySummaryJob = new cron.CronJob(
    ENV.DAILY_SUMMARY_CRON || "0 18 * * *",
    async () => {
        try {
            console.log("[Cron] Sending the daily summary email...");
            await sendDailySummaryEmail();
        } catch (error) {
            console.error("[Cron] Daily Summary Job failed:", error.message);
        }
    },
    null,
    false,
    ENV.DAILY_SUMMARY_TIMEZONE || "Asia/Kolkata"
);

const jobManager = {
    start: () => {
        pingJob.start();
        if (ENV.DAILY_SUMMARY_ENABLED) {
            dailySummaryJob.start();
            console.log(`⏰ Daily summary email scheduled (${ENV.DAILY_SUMMARY_CRON}, ${ENV.DAILY_SUMMARY_TIMEZONE}). Next run: ${dailySummaryJob.nextDate().toISO()}`);
        }
    },
    stop: () => {
        pingJob.stop();
        dailySummaryJob.stop();
    },
    pingJob,
    dailySummaryJob,
};

export default jobManager;
