"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import axios from "axios";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";
import { FetchProductsListOne } from "../_lib/ProductListOne";

type Product = {
  id: number;
  title: string;
  slug: string;
  brand: string;
  price: string;
  currency: string;
  featureImage: string | null;
};

type RecommendationResponse = {
  products: Product[];
  personalized: boolean;
};

type ProductSearchResponse = {
  products: Product[];
};

type ProductListOneProps = {
  personalize?: boolean;
  tag?: string;
  title?: string;
  eyebrow?: string;
  description?: string;
};

export default function ProductListOne({
  personalize = false,
  tag,
  title,
  eyebrow,
  description,
}: ProductListOneProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [isPersonalized, setIsPersonalized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isInitializing = useAuthStore((state) => state.isInitializing);

  useEffect(() => {
    if (personalize && isInitializing) {
      return;
    }

    let active = true;

    async function loadProducts() {
      setIsLoading(true);
      setError(null);

      try {
        if (personalize && isAuthenticated) {
          const { data } = await api.get<RecommendationResponse>(
            "/product/recommendations",
          );
          if (!active) return;
          setProducts(data.products);
          setIsPersonalized(data.personalized);
        } else if (personalize || tag) {
          const { data } = await api.get<ProductSearchResponse>(
            "/product/search",
            {
              params: {
                tag: tag ?? "Best Sellers",
                inStock: true,
                ...(tag ? { sort: "newest" } : {}),
              },
            },
          );
          if (!active) return;
          setProducts(data.products.slice(0, 4));
          setIsPersonalized(false);
        } else {
          const existingProducts = await FetchProductsListOne();
          if (!active) return;
          setProducts(existingProducts);
          setIsPersonalized(false);
        }
      } catch (loadError) {
        if (!active) return;
        setError(
          axios.isAxiosError<{ message?: string }>(loadError)
            ? (loadError.response?.data?.message ??
                "We couldn't load products right now.")
            : loadError instanceof Error
              ? loadError.message
              : "We couldn't load products right now.",
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadProducts();
    return () => {
      active = false;
    };
  }, [isAuthenticated, isInitializing, personalize, tag]);

  const heading =
    title ??
    (!personalize
      ? "Similar Products"
      : isPersonalized
        ? "Picked for you"
        : "Best-loved skincare");
  const sectionEyebrow =
    eyebrow ??
    (personalize
      ? isPersonalized
        ? "Made for your routine"
        : "The community favorites"
      : undefined);
  const sectionDescription =
    description ??
    (!personalize
      ? "Explore more from our collection."
      : isPersonalized
        ? "Inspired by products from your recent image searches."
        : "A few customer favorites to start with.");
  const headingId = `product-list-${(
    tag ?? (personalize ? "recommendations" : "similar")
  )
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}-heading`;

  return (
    <section className="py-12 lg:py-20" aria-labelledby={headingId}>
      <div className="mx-auto max-w-7xl px-4">
        <header className="mb-7 flex items-end justify-between gap-4 md:mb-9">
          <div>
            {sectionEyebrow && (
              <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                {sectionEyebrow}
              </p>
            )}
            <h2 id={headingId} className="font-heading text-2xl md:text-3xl">
              {heading}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              {sectionDescription}
            </p>
          </div>
          <Button
            variant="link"
            size="sm"
            className="px-0!"
            render={
              <Link
                href={`/search?tag=${encodeURIComponent(tag ?? "Best Sellers")}`}
              />
            }
            nativeButton={false}
          >
            View all
            <ChevronRight className="size-3.5" />
          </Button>
        </header>

        <div
          className="grid grid-cols-2 gap-x-3 gap-y-7 md:gap-x-5 md:gap-y-9 lg:grid-cols-4 lg:gap-x-6"
          aria-busy={isLoading}
        >
          {isLoading ? (
            <>
              <span className="sr-only" role="status">
                Loading products
              </span>
              {Array.from({ length: 4 }, (_, index) => (
                <ProductSkeleton key={index} />
              ))}
            </>
          ) : (
            products.map((product) => (
              <Product
                key={product.id}
                product={product}
                personalized={isPersonalized}
                recommendationsEnabled={personalize}
              />
            ))
          )}
        </div>
        {!isLoading && !error && products.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            No products are available right now.
          </p>
        )}
        {error && (
          <p className="mt-4 text-sm text-destructive" role="status">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="min-w-0" aria-hidden="true">
      <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
      <div className="pt-4">
        <Skeleton className="h-3 w-1/3" />
        <div className="mt-3 space-y-2">
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-3/5" />
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="size-9 rounded-full" />
        </div>
      </div>
    </div>
  );
}

const Product = ({
  product,
  personalized,
  recommendationsEnabled,
}: {
  product: Product;
  personalized: boolean;
  recommendationsEnabled: boolean;
}) => (
  <article className="flex min-w-0 flex-col">
    <Link
      href={`/product/${product.slug}`}
      aria-label={`View ${product.title}`}
      className="group flex min-w-0 flex-1 flex-col rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
    >
      <figure className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-muted">
        {product.featureImage && (
          <Image
            fill
            sizes="(max-width: 768px) 50vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
            src={product.featureImage}
            alt={product.title}
          />
        )}
        <Badge
          variant="secondary"
          className="absolute left-3 top-3 h-6 border border-border/70 bg-background px-2.5 text-[11px] shadow-sm"
        >
          {personalized
            ? "Picked for you"
            : recommendationsEnabled
              ? "Best seller"
              : "More to explore"}
        </Badge>
      </figure>
      <div className="flex flex-1 flex-col pt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {product.brand}
        </p>
        <h3 className="mt-2 line-clamp-2 min-h-10 text-sm font-medium leading-5 text-foreground transition-colors group-hover:text-primary">
          {product.title}
        </h3>
      </div>
    </Link>
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
      <p className="text-sm font-semibold tabular-nums">
        {product.currency} {product.price}
      </p>
      <Button
        variant="outline"
        size="icon-lg"
        className="rounded-full border-border transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
        render={
          <Link
            href={`/product/${product.slug}`}
            aria-label={`View ${product.title}`}
          />
        }
        nativeButton={false}
      >
        <ArrowUpRight className="size-4" />
      </Button>
    </div>
  </article>
);
