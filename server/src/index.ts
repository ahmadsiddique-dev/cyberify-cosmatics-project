import "dotenv/config";

import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";

import { closePool } from "./lib/db.ts";
import {
    errorHandler,
    notFoundHandler,
} from "./middleware/error.middleware.ts";
import { requestId } from "./middleware/requestId.ts";
import ProductRoute from "./router/product.routes.ts";
import UserRoute from "./router/auth.routes.ts";

/**
 * Fail fast in production instead of booting a half-configured API.
 * This prevents the classic "works locally, 500s on the host" deploy.
 */
function assertProductionEnv() {
    if (process.env.NODE_ENV !== "production") {
        return;
    }

    const required = [
        "DATABASE_URL",
        "CLIENT_ORIGIN",
        "ACCESS_TOKEN_SECRET",
        "REFRESH_TOKEN_SECRET",
        "OTP_HASH_SECRET",
        "AI_GATEWAY_API_KEY",
        "RESEND_API_KEY",
        "RESEND_FROM_EMAIL",
        "CF_ENDPOINT",
        "ACCESS_KEY_ID",
        "SECRET_ACCESS_KEY",
        "R2_BUCKET",
    ];

    const missing = required.filter((name) => !process.env[name]?.trim());

    if (missing.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missing.join(", ")}`
        );
    }
}

assertProductionEnv();

export const app = express();

app.use(requestId);

// Render/EC2 sits behind a proxy. Set TRUST_PROXY to the number of proxies
// in front of Express (Render/nginx = 1, Cloudflare + Render = 2).
const trustProxy = Number(process.env.TRUST_PROXY ?? 1);
app.set("trust proxy", Number.isFinite(trustProxy) ? trustProxy : 1);
app.disable("x-powered-by");

const allowedOrigins = (process.env.CLIENT_ORIGIN ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

const allowedOriginPatterns = (process.env.CLIENT_ORIGIN_REGEX ?? "")
    .split(",")
    .map((pattern) => pattern.trim())
    .filter(Boolean)
    .map((pattern) => new RegExp(pattern));

app.use(
    helmet({
        // The frontend loads uploaded images from the API origin, so do not
        // send Cross-Origin-Resource-Policy: same-origin.
        crossOriginResourcePolicy: { policy: "cross-origin" },
    })
);

app.use(
    cors({
        origin(origin, callback) {
            // Allow server-to-server calls, curl, and platform health checks.
            if (!origin) {
                return callback(null, true);
            }

            const normalized = origin.replace(/\/+$/, "");

            if (
                allowedOrigins.includes(normalized) ||
                allowedOriginPatterns.some((pattern) =>
                    pattern.test(normalized)
                )
            ) {
                return callback(null, true);
            }

            // No CORS headers -> the browser blocks it. Returning false keeps
            // the request from turning into a confusing 500.
            return callback(null, false);
        },
        credentials: true,
    })
);

// JSON bodies are small; uploads use multipart via multer. Keeping a tight
// limit rejects accidental large JSON payloads before they reach a controller.
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", uptime: process.uptime() });
});

app.use("/api/v1/product", ProductRoute);
app.use("/api/v1/auth", UserRoute);

app.use(notFoundHandler);
app.use(errorHandler);

const port = Number(process.env.PORT ?? 4000);

const server = app.listen(port, () => {
    console.log(`Server is up and running on port ${port}`);
});

function shutdown(signal: string, exitCode = 0) {
    console.log(`${signal} received, shutting down...`);

    server.close(() => {
        closePool()
            .catch((error) =>
                console.error("Failed to close the database pool:", error)
            )
            .finally(() => process.exit(exitCode));
    });

    // Do not hang forever if connections never drain.
    setTimeout(() => process.exit(exitCode || 1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("uncaughtException", (error) => {
    console.error("Uncaught exception:", error);
    shutdown("uncaughtException", 1);
});

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
});
