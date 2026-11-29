import sharp from "sharp";

/**
 * Downscales/normalizes the upload before it leaves the server.
 *
 * - 768px is enough for skin analysis, and a smaller JPEG means fewer image
 *   tokens for the vision model and a faster R2 upload.
 * - `rotate()` applies EXIF orientation and sharp strips metadata by default.
 */
export const imageBuffer = async (input: string | Buffer) => {
    return sharp(input)
        .rotate()
        .resize({
            width: 768,
            withoutEnlargement: true,
        })
        .flatten({ background: "#ffffff" })
        .jpeg({
            quality: 75,
        })
        .toBuffer();
};
