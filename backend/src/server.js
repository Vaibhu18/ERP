import http from "http"
import app from "./app.js"
import ENV from "./config/env.js";
import connectDB from "./config/db.js";
import job from "./config/cron.js";

const server = http.createServer(app);

async function startServer() {
    try {
        await connectDB();

        job.start();

        server.listen(ENV.PORT, () => {
            console.log(`🚀 Server is running on port ${ENV.PORT}`);
        })
    } catch (error) {
        console.error("❌ Failed to initialize application:", error);
        process.exit(1);
    }
}

startServer();