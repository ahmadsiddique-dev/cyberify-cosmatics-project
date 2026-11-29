import type { NextFunction, Request, Response } from "express";

import { UnauthorizedError } from "../lib/errors.ts";
import { VerifyAccessToken } from "../lib/authToken.ts";

export interface AccessTokenPayload {
    userId: number;
    userName: string;
    email: string;
}

declare global {
    namespace Express {
        interface Request {
            user?: AccessTokenPayload;
        }
    }
}

export function RequireAuth(req: Request, _res: Response, next: NextFunction) {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
        throw new UnauthorizedError();
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (!token) {
        throw new UnauthorizedError();
    }

    let decoded: Partial<AccessTokenPayload>;

    try {
        decoded = VerifyAccessToken(token) as Partial<AccessTokenPayload>;
    } catch (error) {
        throw new UnauthorizedError("Invalid or expired access token", {
            cause: error,
        });
    }

    if (
        typeof decoded.userId !== "number" ||
        typeof decoded.userName !== "string" ||
        typeof decoded.email !== "string"
    ) {
        throw new UnauthorizedError("Invalid access token");
    }

    req.user = {
        userId: decoded.userId,
        userName: decoded.userName,
        email: decoded.email,
    };

    return next();
}

/**
 * Use inside routes guarded by `RequireAuth`. It throws a 401 instead of
 * relying on `req.user!`, so the error path is handled consistently even if a
 * route is ever mounted without the middleware by mistake.
 */
export function getAuthenticatedUserId(req: Request): number {
    if (!req.user) {
        throw new UnauthorizedError();
    }

    return req.user.userId;
}
