import {
    boolean,
    integer,
    jsonb,
    pgTable,
    serial,
    text,
    timestamp,
    varchar,
} from "drizzle-orm/pg-core";
import UserTable from "./user.schema.ts";

export const SearchTable = pgTable("searches", {
    id: serial().primaryKey(),
    userId: integer()
        .references(() => UserTable.id, { onDelete: "cascade" })
        .notNull(),
    // Stored in the existing "image" column, but it now holds the public R2 URL.
    imageUrl: text("image").notNull(),
    imageHash: varchar("imageHash", { length: 64 }),
    summary: text("summary"),
    resultIds: jsonb("resultIds").$type<number[]>(),
    isDeleted: boolean("isDeleted").default(false).notNull(),
    createdAt: timestamp().defaultNow().notNull(),
    updatedAt: timestamp()
        .defaultNow()
        .$onUpdate(() => new Date())
        .notNull(),
});
