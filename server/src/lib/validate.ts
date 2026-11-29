import type { ZodType } from "zod";

import { BadRequestError } from "./errors.ts";

/**
 * Validates `value` with a Zod schema and throws a typed 400 on failure.
 *
 * Keeping this in one place means every controller returns the same validation
 * payload (`message` = first issue, `details` = all issues).
 */
export function parseInput<T>(schema: ZodType<T>, value: unknown): T {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw new BadRequestError(
            result.error.issues[0]?.message ?? "Invalid input",
            {
                code: "VALIDATION_ERROR",
                details: result.error.issues,
                cause: result.error,
            }
        );
    }

    return result.data;
}
