import { ZodError } from "zod";

/**
 * Central error model.
 *
 * Controllers throw these instead of writing `res.status(...).json(...)` by
 * hand. A single error middleware turns them into the HTTP response, so status
 * codes, payload shape, logging, and `Retry-After` headers stay consistent.
 */
export type AppErrorOptions = {
    code?: string;
    details?: unknown;
    extra?: Record<string, unknown>;
    cause?: unknown;
};

function defaultCode(status: number): string {
    switch (status) {
        case 400:
            return "BAD_REQUEST";
        case 401:
            return "UNAUTHORIZED";
        case 403:
            return "FORBIDDEN";
        case 404:
            return "NOT_FOUND";
        case 409:
            return "CONFLICT";
        case 413:
            return "PAYLOAD_TOO_LARGE";
        case 422:
            return "UNPROCESSABLE_ENTITY";
        case 429:
            return "TOO_MANY_REQUESTS";
        case 502:
            return "BAD_GATEWAY";
        case 503:
            return "SERVICE_UNAVAILABLE";
        case 504:
            return "GATEWAY_TIMEOUT";
        default:
            return "INTERNAL_SERVER_ERROR";
    }
}

export class AppError extends Error {
    readonly status: number;
    readonly code: string;
    readonly details?: unknown;
    readonly extra?: Record<string, unknown>;

    constructor(
        status: number,
        message: string,
        options: AppErrorOptions = {}
    ) {
        super(
            message,
            options.cause !== undefined ? { cause: options.cause } : undefined
        );
        this.name = new.target.name;
        this.status = status;
        this.code = options.code ?? defaultCode(status);
        this.details = options.details;
        this.extra = options.extra;
    }
}

export class BadRequestError extends AppError {
    constructor(message = "Invalid request", options: AppErrorOptions = {}) {
        super(400, message, options);
    }
}

export class UnauthorizedError extends AppError {
    constructor(
        message = "Authentication required",
        options: AppErrorOptions = {}
    ) {
        super(401, message, options);
    }
}

export class ForbiddenError extends AppError {
    constructor(
        message = "You do not have permission to do that",
        options: AppErrorOptions = {}
    ) {
        super(403, message, options);
    }
}

export class NotFoundError extends AppError {
    constructor(message = "Not found", options: AppErrorOptions = {}) {
        super(404, message, options);
    }
}

export class ConflictError extends AppError {
    constructor(
        message = "This conflicts with existing data",
        options: AppErrorOptions = {}
    ) {
        super(409, message, options);
    }
}

export class PayloadTooLargeError extends AppError {
    constructor(
        message = "Request is too large",
        options: AppErrorOptions = {}
    ) {
        super(413, message, options);
    }
}

export class UnprocessableEntityError extends AppError {
    constructor(
        message = "Unable to process this request",
        options: AppErrorOptions = {}
    ) {
        super(422, message, options);
    }
}

export class TooManyRequestsError extends AppError {
    readonly retryAfterSeconds: number;

    constructor(
        message = "Too many requests. Please try again later.",
        retryAfterSeconds = 60,
        options: AppErrorOptions = {}
    ) {
        super(429, message, {
            code: "TOO_MANY_REQUESTS",
            ...options,
            extra: { retryAfterSeconds, ...options.extra },
        });
        this.retryAfterSeconds = retryAfterSeconds;
    }
}

export class InternalServerError extends AppError {
    constructor(
        message = "Internal server error",
        options: AppErrorOptions = {}
    ) {
        super(500, message, options);
    }
}

export class BadGatewayError extends AppError {
    constructor(
        message = "An upstream service is unavailable. Please try again.",
        options: AppErrorOptions = {}
    ) {
        super(502, message, options);
    }
}

export class ServiceUnavailableError extends AppError {
    constructor(
        message = "This service is temporarily unavailable. Please try again.",
        options: AppErrorOptions = {}
    ) {
        super(503, message, options);
    }
}

export class GatewayTimeoutError extends AppError {
    constructor(
        message = "The upstream service timed out. Please try again.",
        options: AppErrorOptions = {}
    ) {
        super(504, message, options);
    }
}

type ErrorRecord = Record<string, unknown>;

function isRecord(value: unknown): value is ErrorRecord {
    return typeof value === "object" && value !== null;
}

/**
 * Drizzle wraps driver errors, so the useful `code` / `name` often lives on
 * `error.cause`. Walk a few levels instead of guessing the wrapper shape.
 */
function getErrorChain(error: unknown): ErrorRecord[] {
    const chain: ErrorRecord[] = [];
    let current: unknown = error;

    for (let depth = 0; depth < 5; depth += 1) {
        if (!isRecord(current)) {
            break;
        }

        chain.push(current);
        current = current.cause;
    }

    return chain;
}

export function isPgUniqueViolation(error: unknown): boolean {
    return getErrorChain(error).some((entry) => entry.code === "23505");
}

/**
 * Runs a database operation and turns a unique-constraint race into a friendly
 * 409. Pre-checks still provide most messages; this covers concurrent requests.
 */
export async function translateUniqueViolation<T>(
    operation: PromiseLike<T>,
    message: string
): Promise<T> {
    try {
        return await operation;
    } catch (error) {
        if (isPgUniqueViolation(error)) {
            throw new ConflictError(message, { cause: error });
        }

        throw error;
    }
}

/**
 * Maps anything thrown in the app to an `AppError` the error middleware can
 * render. Unknown errors intentionally become a generic 500 so internal
 * details never leak to clients.
 */
export function toHttpError(error: unknown): AppError {
    if (error instanceof AppError) {
        return error;
    }

    if (error instanceof ZodError) {
        return new BadRequestError(
            error.issues[0]?.message ?? "Invalid input",
            {
                code: "VALIDATION_ERROR",
                details: error.issues,
                cause: error,
            }
        );
    }

    const chain = getErrorChain(error);
    const some = (predicate: (entry: ErrorRecord) => boolean) =>
        chain.some(predicate);

    if (some((entry) => entry.type === "entity.parse.failed")) {
        return new BadRequestError("Invalid JSON body", {
            code: "INVALID_JSON",
            cause: error,
        });
    }

    if (some((entry) => entry.type === "entity.too.large")) {
        return new PayloadTooLargeError("Request body is too large", {
            cause: error,
        });
    }

    if (
        some(
            (entry) =>
                entry.name === "MulterError" && entry.code === "LIMIT_FILE_SIZE"
        )
    ) {
        return new PayloadTooLargeError("The uploaded file is too large", {
            cause: error,
        });
    }

    if (some((entry) => entry.name === "MulterError")) {
        return new BadRequestError("The upload could not be processed", {
            cause: error,
        });
    }

    if (
        some(
            (entry) =>
                entry.name === "JsonWebTokenError" ||
                entry.name === "TokenExpiredError" ||
                entry.name === "NotBeforeError"
        )
    ) {
        return new UnauthorizedError("Invalid or expired token", {
            code: "INVALID_TOKEN",
            cause: error,
        });
    }

    if (some((entry) => entry.code === "23505")) {
        return new ConflictError("A record with these details already exists", {
            code: "DUPLICATE",
            cause: error,
        });
    }

    if (some((entry) => entry.code === "23503")) {
        return new ConflictError("This action conflicts with related data", {
            code: "FOREIGN_KEY_VIOLATION",
            cause: error,
        });
    }

    if (some((entry) => entry.code === "23502" || entry.code === "22P02")) {
        return new BadRequestError("Invalid data provided", {
            code: "INVALID_DATA",
            cause: error,
        });
    }

    if (
        some(
            (entry) =>
                entry.name === "NoSuchKey" ||
                (isRecord(entry.$metadata) &&
                    entry.$metadata.httpStatusCode === 404)
        )
    ) {
        return new NotFoundError("Resource not found", {
            code: "NOT_FOUND",
            cause: error,
        });
    }

    if (some((entry) => isRecord(entry.$metadata))) {
        return new BadGatewayError("The storage service is unavailable", {
            code: "STORAGE_UNAVAILABLE",
            cause: error,
        });
    }

    if (
        some(
            (entry) =>
                entry.name === "TimeoutError" || entry.name === "AbortError"
        )
    ) {
        return new GatewayTimeoutError("The upstream service timed out", {
            code: "UPSTREAM_TIMEOUT",
            cause: error,
        });
    }

    return new InternalServerError("Internal server error", { cause: error });
}
