"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { LoaderCircle, Search, SlidersHorizontal } from "lucide-react";
import type { FormEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

type Product = {
  id: number;
  title: string;
  slug: string;
  brand: string;
  price: string;
  currency: string;
  featureImage: string | null;
  tags: string[] | null;
};

type Facet = {
  value: string;
  count: number;
};

type SearchResponse = {
  products: Product[];
  total: number;
  page: number;
  pageSize: number;
  facets: {
    brands: Facet[];
    tags: Facet[];
    priceRange: {
      min: string;
      max: string;
      currency: string;
    };
  };
};

const selectClassName =
  "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default function SearchExperience() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const parameterString = searchParams.toString();
  const query = searchParams.get("q") ?? "";
  const [responseState, setResponseState] = useState<{
    parameterString: string;
    data: SearchResponse;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    parameterString: string;
    message: string;
  } | null>(null);
  const [unavailableImages, setUnavailableImages] = useState<{
    parameterString: string;
    productIds: number[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = Object.fromEntries(
      new URLSearchParams(parameterString).entries(),
    );

    api
      .get<SearchResponse>("/product/search", { params })
      .then(({ data }) => {
        if (!cancelled) {
          setResponseState({ parameterString, data });
          setErrorState(null);
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        const message = axios.isAxiosError<{ message?: string }>(cause)
          ? cause.response?.data?.message ?? cause.message
          : "Unable to load products. Please try again.";
        setErrorState({ parameterString, message });
      });

    return () => {
      cancelled = true;
    };
  }, [parameterString]);

  const results =
    responseState?.parameterString === parameterString
      ? responseState.data
      : null;
  const error =
    errorState?.parameterString === parameterString
      ? errorState.message
      : null;
  const loading = results === null && error === null;
  const unavailableProductIds =
    unavailableImages?.parameterString === parameterString
      ? unavailableImages.productIds
      : [];
  const productsWithImages =
    results?.products.filter(
      (product): product is Product & { featureImage: string } =>
        Boolean(product.featureImage) &&
        !unavailableProductIds.includes(product.id),
    ) ?? [];

  function hideUnavailableProduct(productId: number) {
    setUnavailableImages((current) => ({
      parameterString,
      productIds: [
        ...new Set([
          ...(current?.parameterString === parameterString
            ? current.productIds
            : []),
          productId,
        ]),
      ],
    }));
  }

  const updateUrl = useCallback(
    (params: URLSearchParams) => {
      const next = params.toString();
      router.push(next ? `/search?${next}` : "/search", { scroll: false });
    },
    [router],
  );

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    for (const key of ["brand", "tag", "minPrice", "maxPrice", "sort"]) {
      const value = formData.get(key);
      if (typeof value === "string" && value) {
        if (key !== "sort" || value !== "relevance") params.set(key, value);
      }
    }
    if (formData.get("inStock") === "on") params.set("inStock", "true");
    params.set("page", "1");
    updateUrl(params);
  }

  function clearFilters() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    updateUrl(params);
  }

  function goToPage(page: number) {
    const params = new URLSearchParams(parameterString);
    params.set("page", String(page));
    updateUrl(params);
  }

  const page = results?.page ?? Number(searchParams.get("page") ?? 1);
  const firstResult = results?.total ? (page - 1) * results.pageSize + 1 : 0;
  const lastResult = Math.min(page * (results?.pageSize ?? 0), results?.total ?? 0);

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 lg:py-16">
      <header className="mb-8">
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Product search
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
          {query ? `Results for “${query}”` : "Browse skincare"}
        </h1>
      </header>

      <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="h-fit rounded-xl border bg-card p-4">
          <div className="mb-4 flex items-center gap-2 font-medium">
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filters
          </div>
          <form
            key={parameterString}
            className="space-y-4"
            onSubmit={applyFilters}
          >
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Brand</span>
              <select
                name="brand"
                className={selectClassName}
                defaultValue={searchParams.get("brand") ?? ""}
              >
                <option value="">All brands</option>
                {results?.facets.brands.map((facet) => (
                  <option key={facet.value} value={facet.value}>
                    {facet.value} ({facet.count})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Product type / tag</span>
              <select
                name="tag"
                className={selectClassName}
                defaultValue={searchParams.get("tag") ?? ""}
              >
                <option value="">All tags</option>
                {results?.facets.tags.map((facet) => (
                  <option key={facet.value} value={facet.value}>
                    {facet.value} ({facet.count})
                  </option>
                ))}
              </select>
              <span className="block text-xs text-muted-foreground">
                Stored types are currently all “skin-care”; tags carry the
                category, concern, and feature details.
              </span>
            </label>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Price (PKR)</legend>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  name="minPrice"
                  min="0"
                  step="any"
                  placeholder="Min"
                  aria-label="Minimum price"
                  defaultValue={searchParams.get("minPrice") ?? ""}
                />
                <Input
                  type="number"
                  name="maxPrice"
                  min="0"
                  step="any"
                  placeholder="Max"
                  aria-label="Maximum price"
                  defaultValue={searchParams.get("maxPrice") ?? ""}
                />
              </div>
              {results && (
                <p className="text-xs text-muted-foreground">
                  Range: {results.facets.priceRange.currency}{" "}
                  {Number(results.facets.priceRange.min).toLocaleString("en-US")}{" "}
                  – {Number(results.facets.priceRange.max).toLocaleString("en-US")}
                </p>
              )}
            </fieldset>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Sort by</span>
              <select
                name="sort"
                className={selectClassName}
                defaultValue={searchParams.get("sort") ?? "relevance"}
              >
                <option value="relevance">Relevance</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="newest">Newest</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="inStock"
                defaultChecked={searchParams.get("inStock") === "true"}
                className="size-4 accent-primary"
              />
              In stock only
            </label>

            <Button type="submit" className="w-full">
              Apply filters
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          </form>
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {loading
                ? "Searching products..."
                : `${firstResult}–${lastResult} of ${results?.total ?? 0} products`}
            </p>
            {query && (
              <Badge variant="secondary">
                <Search aria-hidden="true" />
                {query}
              </Badge>
            )}
          </div>

          {error ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
              {error}
            </div>
          ) : loading && !results ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border py-20 text-muted-foreground">
              <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
              Loading products...
            </div>
          ) : results?.products.length ? (
            <>
              {productsWithImages.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {productsWithImages.map((product) => (
                    <SearchProductCard
                      key={`${parameterString}:${product.id}`}
                      product={product}
                      onImageUnavailable={hideUnavailableProduct}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed p-10 text-center">
                  <h2 className="font-medium">No products with available images</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Try another search or come back later.
                  </p>
                </div>
              )}

              {results.total > results.pageSize && (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <Button
                    variant="outline"
                    disabled={page <= 1 || loading}
                    onClick={() => goToPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {Math.ceil(results.total / results.pageSize)}
                  </span>
                  <Button
                    variant="outline"
                    disabled={page * results.pageSize >= results.total || loading}
                    onClick={() => goToPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed p-10 text-center">
              <h2 className="font-medium">No products found</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Try another search or clear some filters.
              </p>
              <Button className="mt-4" variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function SearchProductCard({
  product,
  onImageUnavailable,
}: {
  product: Product & { featureImage: string };
  onImageUnavailable: (productId: number) => void;
}) {
  const [imageSource, setImageSource] = useState(product.featureImage);
  const [retryCount, setRetryCount] = useState(0);

  function handleImageError() {
    if (retryCount === 0) {
      setRetryCount(1);
      setImageSource(getRetryImageSource(product.featureImage));
      return;
    }

    onImageUnavailable(product.id);
  }

  return (
    <article className="group overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/30">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <Image
          key={`${imageSource}:${retryCount}`}
          src={imageSource}
          alt={product.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
          onError={handleImageError}
        />
      </div>
      <div className="space-y-2 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {product.brand}
        </p>
        <h2 className="line-clamp-2 min-h-10 font-medium">{product.title}</h2>
        <p className="font-semibold">
          {product.currency}{" "}
          {Number(product.price).toLocaleString("en-US", {
            maximumFractionDigits: 2,
          })}
        </p>
        {!!product.tags?.length && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {product.tags.slice(0, 2).map((productTag) => (
              <Badge
                key={productTag}
                variant="outline"
                className="max-w-full truncate"
              >
                {productTag}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

function getRetryImageSource(source: string) {
  const hashIndex = source.indexOf("#");
  const url = hashIndex === -1 ? source : source.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : source.slice(hashIndex);

  if (/[?&](?:x-amz-[^=]+|signature|token|expires)=/i.test(url)) {
    return source;
  }

  return `${url}${url.includes("?") ? "&" : "?"}_retry=${Date.now()}${hash}`;
}
