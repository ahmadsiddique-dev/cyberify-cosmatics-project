import type { RequestHandler } from "express";

import { BadRequestError } from "../lib/errors.ts";
import { getImageFromR2 } from "../lib/S3.ts";

const IMAGE_NAME_PATTERN = /^[a-f0-9]{64}\.jpg$/;

/**
 * Builds a handler that serves hashed images from one R2 prefix.
 *
 * The product and profile image routes used to duplicate this logic. A missing
 * object now surfaces as a 404 from the central error handler instead of a
 * catch-all `404` that also hid storage/config failures.
 */
export function imageHandler(
    prefix: "searches" | "profile-images"
): RequestHandler {
    return async (req, res) => {
        const file = req.params.file;

        if (typeof file !== "string" || !IMAGE_NAME_PATTERN.test(file)) {
            throw new BadRequestError("Invalid image name");
        }

        const image = await getImageFromR2(`${prefix}/${file}`);

        res.setHeader("Content-Type", image.contentType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");

        res.send(image.body);
    };
}
