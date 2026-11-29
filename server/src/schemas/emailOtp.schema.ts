import {
    index,
    integer,
    pgTable,
    text,
    timestamp,
    uuid,
    varchar,
} from "drizzle-orm/pg-core";

import UserTable from "./user.schema.ts";

export const EmailOtpTable = pgTable(
    "email_otp_challenges",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        userId: integer("userId")
            .references(() => UserTable.id, { onDelete: "cascade" })
            .notNull(),
        purpose: varchar("purpose", { length: 32 }).notNull(),
        email: varchar("email", { length: 100 }).notNull(),
        codeHash: text("codeHash").notNull(),
        attempts: integer("attempts").default(0).notNull(),
        expiresAt: timestamp("expiresAt").notNull(),
        consumedAt: timestamp("consumedAt"),
        createdAt: timestamp("createdAt").defaultNow().notNull(),
    },
    (table) => [
        index("email_otp_user_purpose_created_idx").on(
            table.userId,
            table.purpose,
            table.createdAt
        ),
    ]
);
