import { Router } from "express";

import {
    DeleteAllSearchHistory,
    DeleteSearchHistoryItem,
    GetProductBySlug,
    GetProductRecommendations,
    GetSearchHistory,
    SearchProduct,
    SearchProducts,
} from "../controller/product.controller.ts";
import { imageHandler } from "../controller/image.controller.ts";
import { upload } from "../lib/uploader.ts";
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
router.get("/images/:file", imageHandler("searches"));

export default router;
