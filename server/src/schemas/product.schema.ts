import {
    boolean,
    index,
    numeric,
    pgTable,
    serial,
    text,
    timestamp,
    varchar,
    vector,
} from "drizzle-orm/pg-core";

const ProductTable = pgTable(
    "products",
    {
        id: serial("id").primaryKey(),
        externalId: varchar("externalId", { length: 50 }).notNull().unique(),
        title: text("title").notNull(),
        description: text("description").notNull(),
        slug: text("slug").notNull(),
        type: varchar({ length: 100 }).notNull(),
        brand: varchar({ length: 100 }).notNull(),
        currency: varchar({ length: 100 }).notNull(),
        available: boolean("available").default(true),
        collection: varchar({ length: 100 }).default("skin-care"),
        price: numeric("price", { precision: 10, scale: 2 }).notNull(),
        images: text("images").array(),
        featureImage: text("featureImage"),
        tags: text("tags").array(),
        embedding: vector("embedding", {
            dimensions: 1536,
        }),
        createdAt: timestamp("createdAt").defaultNow().notNull(),
        updatedAt: timestamp("updatedAt")
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
    },
    (table) => [
        index("products_embedding_hnsw_idx").using(
            "hnsw",
            table.embedding.op("vector_cosine_ops")
        ),
    ]
);

export default ProductTable;
