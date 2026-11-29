import crypto from "crypto";

import { and, desc, eq } from "drizzle-orm";
import type { Request, Response } from "express";

import { analyzeImage, embedText, type ImageAnalysis } from "../lib/ai.ts";
import { imageBuffer } from "../lib/createImageBuffer.ts";
import { db } from "../lib/db.ts";
import { uploadImageToR2 } from "../lib/S3.ts";
import { QueryProducts } from "../lib/similartySearch.ts";
import { SearchTable } from "../schemas/search.schema.ts";

const MAX_RESULTS = 5;

function getUserId(req: Request): number | null {
    return req.user?.userId ?? null;
}

const SearchProduct = async (req: Request, res: Response) => {
    const userId = getUserId(req);

    if (!userId) {
        return res.status(401).json({ message: "Authentication required" });
    }

    if (!req.file) {
        return res
            .status(400)
            .json({ message: "A 'searchImage' image file is required" });
    }

    let optimized: Buffer;

    try {
        // One decode + resize for both the upload and the vision model.
        optimized = await imageBuffer(req.file.buffer);
    } catch {
        return res.status(400).json({
            message:
                "That image could not be read. Please try a different photo.",
        });
    }

    try {
        const imageHash = crypto
            .createHash("sha256")
            .update(optimized)
            .digest("hex");
        const imageKey = `searches/${imageHash}.jpg`;
        const host = req.get("host") ?? `localhost:${process.env.PORT ?? 4000}`;
        const requestBaseUrl = `${req.protocol}://${host}`;

        // R2 upload and vision analysis are independent, so run them together.
        const uploadPromise = uploadImageToR2(
            imageKey,
            optimized,
            "image/jpeg",
            requestBaseUrl
        );
        // Avoid an unhandled rejection if the analysis below fails first.
        void uploadPromise.catch(() => undefined);

        // Re-using the description for a previously uploaded image skips the
        // slow vision call (~3-6s); embedding + vector search still run fresh.
        const [cached] = await db
            .select({ summary: SearchTable.summary })
            .from(SearchTable)
            .where(
                and(
                    eq(SearchTable.userId, userId),
                    eq(SearchTable.imageHash, imageHash)
                )
            )
            .orderBy(desc(SearchTable.createdAt))
            .limit(1);

        let analysis: ImageAnalysis;

        if (cached?.summary) {
            analysis = { imageUsable: true, summary: cached.summary };
        } else {
            analysis = await analyzeImage(optimized);
        }

        // Embedding only depends on the analysis, so overlap it with the upload.
        const [upload, embedding] = await Promise.all([
            uploadPromise,
            analysis.imageUsable
                ? embedText(analysis.summary)
                : Promise.resolve(null),
        ]);

        if (!analysis.imageUsable || !embedding) {
            return res.status(422).json({
                message:
                    "We couldn't analyze that image. Please upload a clear, well-lit photo of the skin area.",
                imageUrl: upload.url,
            });
        }

        const products = await QueryProducts(embedding, MAX_RESULTS);

        const [search] = await db
            .insert(SearchTable)
            .values({
                userId,
                imageUrl: upload.url,
                imageHash,
                summary: analysis.summary,
                resultIds: products.map((product) => product.id),
            })
            .returning({
                id: SearchTable.id,
                createdAt: SearchTable.createdAt,
            });

        return res.status(200).json({
            searchId: search.id,
            imageUrl: upload.url,
            summary: analysis.summary,
            products,
        });
    } catch (error) {
        console.error(
            "Product image search failed:",
            error instanceof Error ? error.message : error
        );

        return res.status(500).json({
            message:
                "Something went wrong while searching. Please try again in a moment.",
        });
    }
};

export { SearchProduct };
