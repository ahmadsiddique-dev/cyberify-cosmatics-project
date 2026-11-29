import "dotenv/config";

import { eq, isNull } from "drizzle-orm";

import { embedText } from "../../lib/ai.ts";
import { db } from "../../lib/db.ts";
import ProductTable from "../../schemas/product.schema.ts";

const CONCURRENCY = Number(process.env.EMBEDDING_CONCURRENCY ?? 8);

async function main() {
    const missing = await db
        .select({
            id: ProductTable.id,
            title: ProductTable.title,
            description: ProductTable.description,
        })
        .from(ProductTable)
        .where(isNull(ProductTable.embedding));

    console.log(`Found ${missing.length} products without embeddings.`);

    let done = 0;
    let failed = 0;

    for (let index = 0; index < missing.length; index += CONCURRENCY) {
        const batch = missing.slice(index, index + CONCURRENCY);

        await Promise.all(
            batch.map(async (product) => {
                try {
                    const embedding = await embedText(product.description);

                    await db
                        .update(ProductTable)
                        .set({ embedding })
                        .where(eq(ProductTable.id, product.id));

                    done++;
                } catch (error) {
                    failed++;
                    console.error(
                        `Failed product ${product.id} (${product.title}):`,
                        error instanceof Error ? error.message : error
                    );
                }
            })
        );

        console.log(`Processed ${done + failed}/${missing.length}`);
    }

    console.log(`Done. Embedded: ${done}, failed: ${failed}.`);
    process.exit(failed > 0 ? 1 : 0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
