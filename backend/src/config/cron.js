import cron from "cron";
import http from "http";
import https from "https";
import ENV from "./env.js";

const client = ENV.API_URL && ENV.API_URL.startsWith("https") ? https : http;

const job = new cron.CronJob("*/14 * * * *", () => {
  client
    .get(ENV.API_URL, (res) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        console.log("GET request sent successfully");
      } else {
        console.log("GET request failed:", res.statusCode);
      }

      res.resume();
    })
    .on("error", (error) => {
      console.error("Error while sending request:", error.message);
    });
});

export default job;

