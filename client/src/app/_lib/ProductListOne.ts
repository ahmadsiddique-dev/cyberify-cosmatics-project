"use server";

import { sql } from "drizzle-orm";

import { db } from "@/lib/db";

export type ExistingProduct = {
  id: number;
  title: string;
  slug: string;
  brand: string;
  price: string;
  currency: string;
  featureImage: string | null;
};

export async function FetchProductsListOne(): Promise<ExistingProduct[]> {
  const result = await db.execute<ExistingProduct>(
    sql`
      SELECT id, title, slug, brand, currency, price, "featureImage"
      FROM products
      WHERE id < 5
    `,
  );

  return result.rows;
}
