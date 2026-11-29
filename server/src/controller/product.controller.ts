import crypto from "crypto";

import {
    and,
    asc,
    count,
    desc,
    eq,
    gte,
    ilike,
    inArray,
    lte,
    max,
    min,
    or,
    sql,
} from "drizzle-orm";
import type { Request, Response } from "express";

import { analyzeImage, embedText, type ImageAnalysis } from "../lib/ai.ts";
import { imageBuffer } from "../lib/createImageBuffer.ts";
import { db } from "../lib/db.ts";
import { uploadImageToR2 } from "../lib/S3.ts";
import { QueryProducts } from "../lib/similartySearch.ts";
import ProductTable from "../schemas/product.schema.ts";
import { SearchTable } from "../schemas/search.schema.ts";

const MAX_RESULTS = 3;
const SEARCH_PAGE_SIZE = 24;
const MAX_SEARCH_LENGTH = 100;

const SearchProducts = async (req: Request, res: Response) => {
    const query = getQueryString(req, "q");
    const brand = getQueryString(req, "brand");
    const tag = getQueryString(req, "tag");
    const sort = getQueryString(req, "sort") || "relevance";
    const minPrice = parsePrice(req.query.minPrice);
    const maxPrice = parsePrice(req.query.maxPrice);
    const page = parsePage(req.query.page);
    const inStock = req.query.inStock === "true";

    if (query.length > MAX_SEARCH_LENGTH) {
        return res.status(400).json({
            message: `Search query must be ${MAX_SEARCH_LENGTH} characters or fewer`,
        });
    }

    if (brand.length > 100 || tag.length > 100) {
        return res.status(400).json({ message: "Invalid product filter" });
    }

    if (
        (req.query.minPrice !== undefined && minPrice === null) ||
        (req.query.maxPrice !== undefined && maxPrice === null)
    ) {
        return res.status(400).json({ message: "Price filters must be valid numbers" });
    }

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
        return res
            .status(400)
            .json({ message: "Minimum price cannot exceed maximum price" });
    }

    if (page === null) {
        return res.status(400).json({ message: "Page must be a positive integer" });
    }

    if (!["relevance", "price_asc", "price_desc", "newest"].includes(sort)) {
        return res.status(400).json({ message: "Invalid sort order" });
    }

    const conditions = [];

    if (query) {
        const pattern = `%${escapeLikePattern(query)}%`;
        conditions.push(
            or(
                ilike(ProductTable.title, pattern),
                ilike(ProductTable.brand, pattern),
                ilike(ProductTable.description, pattern),
                sql`${ProductTable.tags}::text ILIKE ${pattern}`
            )!
        );
    }

    if (brand) {
        conditions.push(eq(ProductTable.brand, brand));
    }

    if (tag) {
        conditions.push(sql`${ProductTable.tags} @> ARRAY[${tag}]::text[]`);
    }

    if (minPrice !== null) {
        conditions.push(gte(ProductTable.price, minPrice.toString()));
    }

    if (maxPrice !== null) {
        conditions.push(lte(ProductTable.price, maxPrice.toString()));
    }

    if (inStock) {
        conditions.push(eq(ProductTable.available, true));
    }

    const where = conditions.length ? and(...conditions) : undefined;
    const offset = (page - 1) * SEARCH_PAGE_SIZE;
    const orderBy =
        sort === "price_asc"
            ? [asc(ProductTable.price), asc(ProductTable.id)]
            : sort === "price_desc"
              ? [desc(ProductTable.price), asc(ProductTable.id)]
              : sort === "newest"
                ? [desc(ProductTable.createdAt), desc(ProductTable.id)]
                : query
                  ? [
                        asc(
                            sql`CASE
                                WHEN ${ProductTable.title} ILIKE ${`%${escapeLikePattern(query)}%`} THEN 0
                                WHEN ${ProductTable.brand} ILIKE ${`%${escapeLikePattern(query)}%`} THEN 1
                                ELSE 2
                            END`
                        ),
                        desc(ProductTable.createdAt),
                    ]
                  : [desc(ProductTable.createdAt), desc(ProductTable.id)];

    try {
        const [products, totalRows, brands, tags, priceRange] = await Promise.all([
            db
                .select({
                    id: ProductTable.id,
                    title: ProductTable.title,
                    slug: ProductTable.slug,
                    brand: ProductTable.brand,
                    price: ProductTable.price,
                    currency: ProductTable.currency,
                    featureImage: ProductTable.featureImage,
                    tags: ProductTable.tags,
                })
                .from(ProductTable)
                .where(where)
                .orderBy(...orderBy)
                .limit(SEARCH_PAGE_SIZE)
                .offset(offset),
            db.select({ total: count() }).from(ProductTable).where(where),
            db
                .select({
                    value: ProductTable.brand,
                    count: count(),
                })
                .from(ProductTable)
                .groupBy(ProductTable.brand)
                .orderBy(asc(ProductTable.brand)),
                db.execute<{ value: string; count: number }>(sql`
                    SELECT tag AS value, COUNT(*)::int AS count
                    FROM products, unnest(tags) AS tag
                    WHERE tag IS NOT NULL AND tag <> ''
                    GROUP BY tag
                    ORDER BY count DESC, tag ASC
                `),
            db
                .select({
                    min: min(ProductTable.price),
                    max: max(ProductTable.price),
                })
                .from(ProductTable),
        ]);

        return res.status(200).json({
            products,
            total: totalRows[0]?.total ?? 0,
            page,
            pageSize: SEARCH_PAGE_SIZE,
            facets: {
                brands: brands.map(({ value, count: productCount }) => ({
                    value,
                    count: productCount,
                })),
                tags: tags.rows,
                priceRange: {
                    min: priceRange[0]?.min ?? "0",
                    max: priceRange[0]?.max ?? "0",
                    currency: "PKR",
                },
            },
        });
    } catch (error) {
        console.error(
            "Product text search failed:",
            error instanceof Error ? error.message : error
        );

        return res.status(500).json({
            message: "Something went wrong while searching. Please try again.",
        });
    }
};

function getQueryString(req: Request, key: string): string {
    const value = req.query[key];
    return typeof value === "string" ? value.trim() : "";
}

function parsePrice(value: unknown): number | null {
    if (value === undefined) {
        return null;
    }

    if (typeof value !== "string" || value.trim() === "") {
        return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parsePage(value: unknown): number | null {
    if (value === undefined) {
        return 1;
    }

    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
        return null;
    }

    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed <= 1000 ? parsed : null;
}

function escapeLikePattern(value: string): string {
    return value.replace(/[\\%_]/g, "\\$&");
}

function getUserId(req: Request): number | null {
    return req.user?.userId ?? null;
}

const GetSearchHistory = async (req: Request, res: Response) => {
    const userId = getUserId(req);

    if (!userId) {
        return res.status(401).json({ message: "Authentication required" });
    }

    try {
        const searches = await db
            .select({
                id: SearchTable.id,
                imageUrl: SearchTable.imageUrl,
                summary: SearchTable.summary,
                resultIds: SearchTable.resultIds,
                createdAt: SearchTable.createdAt,
            })
            .from(SearchTable)
            .where(eq(SearchTable.userId, userId))
            .orderBy(desc(SearchTable.createdAt))
            .limit(20);

        const resultIds = [
            ...new Set(
                searches.flatMap((search) =>
                    Array.isArray(search.resultIds) ? search.resultIds : []
                )
            ),
        ];

        const products = resultIds.length
            ? await db
                  .select({
                      id: ProductTable.id,
                      title: ProductTable.title,
                      slug: ProductTable.slug,
                      brand: ProductTable.brand,
                      price: ProductTable.price,
                      currency: ProductTable.currency,
                      featureImage: ProductTable.featureImage,
                      tags: ProductTable.tags,
                  })
                  .from(ProductTable)
                  .where(inArray(ProductTable.id, resultIds))
            : [];

        const productById = new Map(products.map((product) => [product.id, product]));

        return res.status(200).json({
            searches: searches.map((search) => ({
                id: search.id,
                imageUrl: search.imageUrl,
                summary: search.summary,
                createdAt: search.createdAt,
                products: (Array.isArray(search.resultIds)
                    ? search.resultIds
                    : []
                )
                    .map((id) => productById.get(id))
                    .filter(
                        (
                            product
                        ): product is (typeof products)[number] =>
                            product !== undefined
                    )
                    .slice(0, MAX_RESULTS),
            })),
        });
    } catch (error) {
        console.error(
            "Loading image search history failed:",
            error instanceof Error ? error.message : error
        );

        return res.status(500).json({
            message: "Something went wrong while loading search history.",
        });
    }
};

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

export { GetSearchHistory, SearchProduct, SearchProducts };
