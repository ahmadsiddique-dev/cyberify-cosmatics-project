import { and, asc, cosineDistance, isNotNull, notInArray } from "drizzle-orm";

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
    excludedProductIds: number[] = []
): Promise<ProductMatch[]> {
    const distance = cosineDistance(ProductTable.embedding, embeddings);
    const conditions = [isNotNull(ProductTable.embedding)];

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
