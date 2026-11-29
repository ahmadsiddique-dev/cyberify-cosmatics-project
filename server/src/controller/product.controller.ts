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
import {
    BadRequestError,
    NotFoundError,
    UnprocessableEntityError,
} from "../lib/errors.ts";
import { uploadImageToR2 } from "../lib/S3.ts";
import { QueryProducts } from "../lib/similartySearch.ts";
import { getAuthenticatedUserId } from "../middleware/auth.middleware.ts";
import ProductTable from "../schemas/product.schema.ts";
import { SearchTable } from "../schemas/search.schema.ts";

const MAX_RESULTS = 3;
const RECOMMENDATION_LIMIT = 4;
const RECENT_SEARCH_LIMIT = 5;
const SEARCH_PAGE_SIZE = 24;
const MAX_SEARCH_LENGTH = 100;
const MAX_IMAGE_SEARCH_INTENT_LENGTH = 300;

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
        throw new BadRequestError(
            `Search query must be ${MAX_SEARCH_LENGTH} characters or fewer`
        );
    }

    if (brand.length > 100 || tag.length > 100) {
        throw new BadRequestError("Invalid product filter");
    }

    if (
        (req.query.minPrice !== undefined && minPrice === null) ||
        (req.query.maxPrice !== undefined && maxPrice === null)
    ) {
        throw new BadRequestError("Price filters must be valid numbers");
    }

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
        throw new BadRequestError("Minimum price cannot exceed maximum price");
    }

    if (page === null) {
        throw new BadRequestError("Page must be a positive integer");
    }

    if (!["relevance", "price_asc", "price_desc", "newest"].includes(sort)) {
        throw new BadRequestError("Invalid sort order");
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
            FROM ${ProductTable}, unnest(${ProductTable.tags}) AS tag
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
};

const GetProductBySlug = async (req: Request, res: Response) => {
    const slug = req.params.slug;

    if (
        typeof slug !== "string" ||
        slug.trim().length === 0 ||
        slug.length > 255
    ) {
        throw new BadRequestError("Invalid product slug");
    }

    const [product] = await db
        .select({
            title: ProductTable.title,
            description: ProductTable.description,
            brand: ProductTable.brand,
            currency: ProductTable.currency,
            available: ProductTable.available,
            price: ProductTable.price,
            images: ProductTable.images,
            featureImage: ProductTable.featureImage,
        })
        .from(ProductTable)
        .where(eq(ProductTable.slug, slug))
        .limit(1);

    if (!product) {
        throw new NotFoundError("Product not found");
    }

    return res.status(200).json({ product });
};

function getQueryString(req: Request, key: string): string {
    const value = req.query[key];
    return typeof value === "string" ? value.trim() : "";
}

function getBodyValue(req: Request, key: string): unknown {
    const body: unknown = req.body;

    if (typeof body !== "object" || body === null || !(key in body)) {
        return undefined;
    }

    return (body as Record<string, unknown>)[key];
}

function getBodyString(req: Request, key: string): string {
    const value = getBodyValue(req, key);

    if (value === undefined) {
        return "";
    }

    if (typeof value !== "string") {
        throw new BadRequestError(`Invalid ${key} filter`);
    }

    return value.trim();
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

const GetProductRecommendations = async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);

    const searches = await db
        .select({ resultIds: SearchTable.resultIds })
        .from(SearchTable)
        .where(
            and(
                eq(SearchTable.userId, userId),
                eq(SearchTable.isDeleted, false)
            )
        )
        .orderBy(desc(SearchTable.createdAt))
        .limit(RECENT_SEARCH_LIMIT);

    const anchorWeights = new Map<number, number>();

    searches.forEach((search, searchIndex) => {
        const recencyWeight = 1 / (searchIndex + 1);
        const resultIds = Array.isArray(search.resultIds)
            ? search.resultIds.slice(0, MAX_RESULTS)
            : [];

        resultIds.forEach((id, rank) => {
            if (!Number.isSafeInteger(id) || id <= 0) {
                return;
            }

            const rankWeight = MAX_RESULTS - rank;
            anchorWeights.set(
                id,
                (anchorWeights.get(id) ?? 0) + recencyWeight * rankWeight
            );
        });
    });

    if (anchorWeights.size > 0) {
        const anchors = await db
            .select({
                id: ProductTable.id,
                embedding: ProductTable.embedding,
            })
            .from(ProductTable)
            .where(inArray(ProductTable.id, [...anchorWeights.keys()]));

        const vectors = anchors.flatMap((anchor) => {
            const embedding = parseEmbedding(anchor.embedding);
            const weight = anchorWeights.get(anchor.id);

            return embedding && weight ? [{ embedding, weight }] : [];
        });
        const dimensions = vectors[0]?.embedding.length;
        const matchingVectors = dimensions
            ? vectors.filter(({ embedding }) => embedding.length === dimensions)
            : [];

        if (matchingVectors.length > 0 && dimensions) {
            const totalWeight = matchingVectors.reduce(
                (total, vector) => total + vector.weight,
                0
            );
            const weightedAverage = Array.from(
                { length: dimensions },
                (_, dimension) =>
                    matchingVectors.reduce(
                        (total, vector) =>
                            total + vector.embedding[dimension] * vector.weight,
                        0
                    ) / totalWeight
            );
            const magnitude = Math.sqrt(
                weightedAverage.reduce(
                    (total, component) => total + component * component,
                    0
                )
            );

            if (magnitude > 0 && Number.isFinite(magnitude)) {
                const preferenceEmbedding = weightedAverage.map(
                    (component) => component / magnitude
                );
                const products = await QueryProducts(
                    preferenceEmbedding,
                    RECOMMENDATION_LIMIT,
                    [...anchorWeights.keys()]
                );

                if (products.length > 0) {
                    return res.status(200).json({
                        products,
                        personalized: true,
                    });
                }
            }
        }
    }

    const products = await db
        .select({
            id: ProductTable.id,
            title: ProductTable.title,
            slug: ProductTable.slug,
            brand: ProductTable.brand,
            price: ProductTable.price,
            currency: ProductTable.currency,
            featureImage: ProductTable.featureImage,
        })
        .from(ProductTable)
        .where(
            and(
                sql`${ProductTable.tags} @> ARRAY['Best Sellers']::text[]`,
                eq(ProductTable.available, true)
            )
        )
        .orderBy(desc(ProductTable.createdAt), desc(ProductTable.id))
        .limit(RECOMMENDATION_LIMIT);

    return res.status(200).json({ products, personalized: false });
};

function parseEmbedding(value: unknown): number[] | null {
    return Array.isArray(value) &&
        value.every(
            (component): component is number =>
                typeof component === "number" && Number.isFinite(component)
        )
        ? value
        : null;
}

const GetSearchHistory = async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);

    const searches = await db
        .select({
            id: SearchTable.id,
            imageUrl: SearchTable.imageUrl,
            summary: SearchTable.summary,
            resultIds: SearchTable.resultIds,
            createdAt: SearchTable.createdAt,
        })
        .from(SearchTable)
        .where(
            and(
                eq(SearchTable.userId, userId),
                eq(SearchTable.isDeleted, false)
            )
        )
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

    const productById = new Map(
        products.map((product) => [product.id, product])
    );

    return res.status(200).json({
        searches: searches.map((search) => ({
            id: search.id,
            imageUrl: search.imageUrl,
            summary: search.summary,
            createdAt: search.createdAt,
            products: (Array.isArray(search.resultIds) ? search.resultIds : [])
                .map((id) => productById.get(id))
                .filter(
                    (product): product is (typeof products)[number] =>
                        product !== undefined
                )
                .slice(0, MAX_RESULTS),
        })),
    });
};

const DeleteSearchHistoryItem = async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const searchId = Number(req.params.id);

    if (!Number.isSafeInteger(searchId) || searchId <= 0) {
        throw new BadRequestError("Invalid search ID");
    }

    const [search] = await db
        .update(SearchTable)
        .set({ isDeleted: true })
        .where(
            and(eq(SearchTable.id, searchId), eq(SearchTable.userId, userId))
        )
        .returning({ id: SearchTable.id });

    if (!search) {
        throw new NotFoundError("Search not found");
    }

    return res.status(200).json({ softDeleted: true });
};

const DeleteAllSearchHistory = async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);

    await db
        .update(SearchTable)
        .set({ isDeleted: true })
        .where(
            and(
                eq(SearchTable.userId, userId),
                eq(SearchTable.isDeleted, false)
            )
        );

    return res.status(200).json({ softDeleted: true });
};

function isProductFocusedImageSummary(
    summary: string | null
): summary is string {
    return Boolean(
        summary &&
        /^Visible concern:/i.test(summary) &&
        /Product direction:/i.test(summary)
    );
}

const SearchProduct = async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const intent = getBodyString(req, "intent");
    const brand = getBodyString(req, "brand");
    const tag = getBodyString(req, "tag");
    const minPriceValue = getBodyValue(req, "minPrice");
    const maxPriceValue = getBodyValue(req, "maxPrice");
    const minPrice = minPriceValue === "" ? null : parsePrice(minPriceValue);
    const maxPrice = maxPriceValue === "" ? null : parsePrice(maxPriceValue);

    if (intent.length > MAX_IMAGE_SEARCH_INTENT_LENGTH) {
        throw new BadRequestError(
            `Shopping preferences must be ${MAX_IMAGE_SEARCH_INTENT_LENGTH} characters or fewer`
        );
    }

    if (brand.length > 100 || tag.length > 100) {
        throw new BadRequestError("Invalid product filter");
    }

    if (
        (minPriceValue !== undefined &&
            minPriceValue !== "" &&
            minPrice === null) ||
        (maxPriceValue !== undefined &&
            maxPriceValue !== "" &&
            maxPrice === null)
    ) {
        throw new BadRequestError("Price filters must be valid numbers");
    }

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
        throw new BadRequestError("Minimum price cannot exceed maximum price");
    }

    if (!req.file) {
        throw new BadRequestError("A 'searchImage' image file is required");
    }

    let optimized: Buffer;

    try {
        // One decode + resize for both the upload and the vision model.
        optimized = await imageBuffer(req.file.buffer);
    } catch {
        throw new BadRequestError(
            "That image could not be read. Please try a different photo."
        );
    }

    const imageHash = crypto
        .createHash("sha256")
        .update(optimized)
        .digest("hex");

    // Re-using the description for a previously uploaded image skips the
    // slow vision call (~3-6s); preferences are embedded afresh per search.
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

    const cachedSummary = cached?.summary ?? null;
    let analysis: ImageAnalysis;

    if (isProductFocusedImageSummary(cachedSummary)) {
        analysis = { imageUsable: true, summary: cachedSummary };
    } else {
        analysis = await analyzeImage(optimized);
    }

    if (!analysis.imageUsable) {
        throw new UnprocessableEntityError(
            "We couldn't analyze that image. Please upload a clear, well-lit photo of the skin area."
        );
    }

    if (cachedSummary && !isProductFocusedImageSummary(cachedSummary)) {
        await db
            .update(SearchTable)
            .set({ summary: analysis.summary })
            .where(
                and(
                    eq(SearchTable.userId, userId),
                    eq(SearchTable.imageHash, imageHash)
                )
            );
    }

    const searchText = [
        analysis.summary,
        intent && `Shopping preferences: ${intent}`,
        tag && `Product type: ${tag}`,
        brand && `Preferred brand: ${brand}`,
    ]
        .filter(Boolean)
        .join("\n");
    const embedding = await embedText(searchText);

    if (!embedding) {
        throw new UnprocessableEntityError(
            "We couldn't match products to that image. Please try again."
        );
    }

    const imageKey = `searches/${imageHash}.jpg`;
    const host = req.get("host") ?? `localhost:${process.env.PORT ?? 4000}`;
    const requestBaseUrl = `${req.protocol}://${host}`;
    const filters = {
        brand: brand || undefined,
        tag: tag || undefined,
        minPrice: minPrice ?? undefined,
        maxPrice: maxPrice ?? undefined,
        currency: minPrice !== null || maxPrice !== null ? "PKR" : undefined,
        inStock: true,
    };

    // Upload and vector search can run together once the image is accepted.
    const [upload, products] = await Promise.all([
        uploadImageToR2(imageKey, optimized, "image/jpeg", requestBaseUrl),
        QueryProducts(embedding, MAX_RESULTS, [], filters),
    ]);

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
};

export {
    DeleteAllSearchHistory,
    DeleteSearchHistoryItem,
    GetProductBySlug,
    GetProductRecommendations,
    GetSearchHistory,
    SearchProduct,
    SearchProducts,
};
