import { Router } from "express";
import multer from "multer";
import type { NextFunction, Request, Response } from "express";

import {
    DeleteAllSearchHistory,
    DeleteSearchHistoryItem,
    GetProductBySlug,
    GetProductRecommendations,
    GetSearchHistory,
    SearchProduct,
    SearchProducts,
} from "../controller/product.controller.ts";
import { getImageFromR2 } from "../lib/S3.ts";
import { MAX_FILE_SIZE, upload } from "../lib/uploader.ts";
import { RequireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/item/:slug", GetProductBySlug);
router.get("/search", SearchProducts);
router.get("/searches", RequireAuth, GetSearchHistory);
router.delete("/searches", RequireAuth, DeleteAllSearchHistory);
router.delete("/searches/:id", RequireAuth, DeleteSearchHistoryItem);
router.get("/recommendations", RequireAuth, GetProductRecommendations);

router.post(
    "/skincare",
    RequireAuth,
    upload.single("searchImage"),
    SearchProduct
);

/**
 * Serves search images from R2. Used as the public URL when the bucket itself
 * is not public (R2_PUBLIC_BASE_URL is unset). The filename is a SHA-256 hash,
 * so the URL is unguessable; no auth header is needed for <img> tags.
 */
router.get("/images/:file", async (req: Request, res: Response) => {
    const file = req.params.file;

    if (typeof file !== "string" || !/^[a-f0-9]{64}\.jpg$/.test(file)) {
        return res.status(400).json({ message: "Invalid image name" });
    }

    try {
        const image = await getImageFromR2(`searches/${file}`);

        res.setHeader("Content-Type", image.contentType);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");

        return res.send(image.body);
    } catch {
        return res.status(404).json({ message: "Image not found" });
    }
});

// Turns multer/upload failures into JSON instead of Express' default HTML page.
router.use(
    (error: unknown, _req: Request, res: Response, next: NextFunction) => {
        if (error instanceof multer.MulterError) {
            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? `Image must be ${Math.round(
                          MAX_FILE_SIZE / (1024 * 1024)
                      )}MB or smaller`
                    : error.message;

            return res.status(413).json({ message });
        }

        if (error instanceof Error) {
            return res.status(400).json({ message: error.message });
        }

        return next(error);
    }
);

export default router;
