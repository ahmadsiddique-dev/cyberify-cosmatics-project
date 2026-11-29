import "dotenv/config";

import data from "./data.json" with { type: "json" };

import { db, pool } from "../../lib/db.ts";
import ProductTable from "../../schemas/product.schema.ts";

type SeedProduct = {
    externalId: string;
    title: string;
    description: string;
    slug: string;
    type: string;
    brand: string;
    currency: string;
    available: boolean;
    collection: string | null;
    price: string;
    images: string[] | null;
    featureImage: string | null;
    tags: string[] | null;
};

type RawSeedProduct = Omit<SeedProduct, "available"> & {
    available: string;
};

const BATCH_SIZE = 100;

const rows: SeedProduct[] = (data as RawSeedProduct[]).map((product) => ({
    externalId: product.externalId,
    title: product.title,
    description: product.description,
    slug: product.slug,
    type: product.type,
    brand: product.brand,
    currency: product.currency,
    available: product.available === "yes",
    collection: product.collection,
    price: product.price,
    images: product.images,
    featureImage: product.featureImage,
    tags: product.tags,
}));

async function main() {
    let inserted = 0;

    for (let index = 0; index < rows.length; index += BATCH_SIZE) {
        const batch = rows.slice(index, index + BATCH_SIZE);

        const result = await db
            .insert(ProductTable)
            .values(batch)
            .onConflictDoNothing({ target: ProductTable.externalId })
            .returning({ id: ProductTable.id });

        inserted += result.length;
        console.log(`Inserted ${inserted}/${rows.length} products`);
    }

    console.log("Product seeding complete.");
}

main()
    .catch((error) => {
        console.error("Product seeding failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
