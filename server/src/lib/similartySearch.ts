import {
    and,
    asc,
    cosineDistance,
    eq,
    gte,
    isNotNull,
    lte,
    notInArray,
    sql,
} from "drizzle-orm";

import { db } from "./db.ts";
import ProductTable from "../schemas/product.schema.ts";

export type ProductMatch = {
    id: number;
    title: string;
    slug: string;
    brand: string;
    price: string;
    currency: string;
    featureImage: string | null;
    similarity: number;
};

export type ProductSearchFilters = {
    brand?: string;
    tag?: string;
    minPrice?: number;
    maxPrice?: number;
    currency?: string;
    inStock?: boolean;
};

/**
 * Returns the products whose descriptions are closest to the query embedding.
 *
 * Only the columns the UI needs are selected (never the 1536-dim vector), and
 * the query is ordered by cosine distance so it can use the HNSW index:
 *
 *   CREATE INDEX products_embedding_hnsw_idx
 *   ON products USING hnsw (embedding vector_cosine_ops);
 */
export async function QueryProducts(
    embeddings: number[],
    limit = 5,
    excludedProductIds: number[] = [],
    filters: ProductSearchFilters = {}
): Promise<ProductMatch[]> {
    const distance = cosineDistance(ProductTable.embedding, embeddings);
    const conditions = [isNotNull(ProductTable.embedding)];

    if (filters.brand) {
        conditions.push(
            sql`lower(${ProductTable.brand}) = lower(${filters.brand})`
        );
    }

    if (filters.tag) {
        conditions.push(
            sql`${ProductTable.tags} @> ARRAY[${filters.tag}]::text[]`
        );
    }

    if (filters.minPrice !== undefined) {
        conditions.push(gte(ProductTable.price, filters.minPrice.toString()));
    }

    if (filters.maxPrice !== undefined) {
        conditions.push(lte(ProductTable.price, filters.maxPrice.toString()));
    }

    if (filters.currency) {
        conditions.push(eq(ProductTable.currency, filters.currency));
    }

    if (filters.inStock) {
        conditions.push(eq(ProductTable.available, true));
    }

    if (excludedProductIds.length > 0) {
        conditions.push(notInArray(ProductTable.id, excludedProductIds));
    }

    const rows = await db
        .select({
            id: ProductTable.id,
            title: ProductTable.title,
            slug: ProductTable.slug,
            brand: ProductTable.brand,
            price: ProductTable.price,
            currency: ProductTable.currency,
            featureImage: ProductTable.featureImage,
            distance,
        })
        .from(ProductTable)
        .where(and(...conditions))
        .orderBy(asc(distance))
        .limit(limit);

    return rows.map(({ distance: rowDistance, ...product }) => ({
        ...product,
        similarity: Number((1 - Number(rowDistance)).toFixed(4)),
    }));
}
