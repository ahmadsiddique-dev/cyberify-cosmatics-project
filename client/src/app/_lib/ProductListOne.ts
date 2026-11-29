"use server";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export async function FetchProductsListOne() {
  const result = await db.execute(
    sql`
    SELECT id, title, "featureImage" AS image, price, "createdAt", "updatedAt"
    FROM products
    WHERE id < 5
    `,
  );
  console.log(result.rows);
  return result.rows
}
