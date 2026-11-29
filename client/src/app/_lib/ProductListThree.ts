"use server";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export async function FetchProductsListThree() {
  const result = await db.execute(
    sql`
    SELECT id, title, "featureImage" AS image, price, "createdAt", "updatedAt"
    FROM products
    WHERE id < 300
    AND id > 295
    `,
  );
  return result.rows
}
