import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";

declare global {
    namespace Express {
        interface Request {
            id: string;
        }
    }
}

/**
 * Adds a request id to every request and echoes it back in the response.
 * Error logs and error bodies include it, so a user-reported failure can be
 * matched to a server log line.
 */
export const requestId: RequestHandler = (req, res, next) => {
    const incoming = req.header("x-request-id");
    req.id = incoming && incoming.length <= 128 ? incoming : randomUUID();
    res.setHeader("X-Request-Id", req.id);
    next();
};
