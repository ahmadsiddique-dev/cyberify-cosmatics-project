import type { ErrorRequestHandler, RequestHandler } from "express";

import { TooManyRequestsError, toHttpError } from "../lib/errors.ts";

export const notFoundHandler: RequestHandler = (req, res) => {
    res.status(404).json({
        message: `Route ${req.method} ${req.path} not found`,
        code: "NOT_FOUND",
    });
};

/**
 * Single place that renders every error. Controllers throw; this decides the
 * status code, logs server errors, and keeps the response shape consistent.
 */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
    // If a response already started streaming, let Express close it.
    if (res.headersSent) {
        return next(error);
    }

    const appError = toHttpError(error);

    if (appError.status >= 500) {
        console.error(
            `[${req.id ?? "-"}] ${req.method} ${req.originalUrl}`,
            error
        );
    } else if (process.env.NODE_ENV !== "production") {
        console.warn(
            `[${req.id ?? "-"}] ${req.method} ${req.originalUrl} -> ${appError.status} ${appError.message}`
        );
    }

    if (appError instanceof TooManyRequestsError) {
        res.setHeader("Retry-After", String(appError.retryAfterSeconds));
    }

    const body: Record<string, unknown> = {
        message: appError.message,
        code: appError.code,
    };

    if (req.id) {
        body.requestId = req.id;
    }

    if (appError.details !== undefined) {
        body.details = appError.details;
    }

    // Extra fields keep backwards-compatible payloads, e.g. the OTP challenge
    // receipt returned with a 503, or `retryAfterSeconds` on a 429.
    if (appError.extra) {
        Object.assign(body, appError.extra);
    }

    return res.status(appError.status).json(body);
};
