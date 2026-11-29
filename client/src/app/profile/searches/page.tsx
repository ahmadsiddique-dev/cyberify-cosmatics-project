"use client";

import React from "react";
import Link from "next/link";
import {
  ImageIcon,
  LoaderCircle,
  ScanSearch,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

type Product = {
  id: number;
  title: string;
  slug: string;
  brand: string;
  price: string;
  currency: string;
  featureImage: string | null;
};

type SearchHistoryItem = {
  id: number;
  imageUrl: string;
  summary: string | null;
  createdAt: string;
  products: Product[];
};

export default function SearchesPage() {
  const [searches, setSearches] = React.useState<SearchHistoryItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState("");
  const [actionError, setActionError] = React.useState("");
  const [deletingIds, setDeletingIds] = React.useState<number[]>([]);
  const [deletingAll, setDeletingAll] = React.useState(false);

  React.useEffect(() => {
    let active = true;

    api
      .get<{ searches: SearchHistoryItem[] }>("/product/searches")
      .then(({ data }) => {
        if (active) setSearches(data.searches);
      })
      .catch(() => {
        if (active) setLoadError("Unable to load your image searches.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function deleteSearch(searchId: number) {
    if (deletingAll || deletingIds.includes(searchId)) return;

    setActionError("");
    setDeletingIds((current) => [...current, searchId]);

    try {
      await api.delete(`/product/searches/${searchId}`);
      setSearches((current) =>
        current.filter((search) => search.id !== searchId)
      );
    } catch {
      setActionError("Unable to remove this search from your history.");
    } finally {
      setDeletingIds((current) =>
        current.filter((id) => id !== searchId)
      );
    }
  }

  async function deleteAllSearches() {
    if (deletingAll || deletingIds.length > 0) return;

    const confirmed = window.confirm(
      `Hide all ${searches.length} searches from your history? Their records will be retained.`
    );
    if (!confirmed) return;

    setActionError("");
    setDeletingAll(true);

    try {
      await api.delete("/product/searches");
      setSearches([]);
    } catch {
      setActionError("Unable to remove your searches from history.");
    } finally {
      setDeletingAll(false);
    }
  }

  return (
    <section aria-labelledby="image-search-history-heading">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 sm:mb-6">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <ScanSearch className="size-4 text-primary" aria-hidden="true" />
            Visual searches
          </div>
          <h2
            id="image-search-history-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Image search history
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Your photos and the products matched to them.
          </p>
        </div>
        {!loading && !loadError && searches.length > 0 && (
          <div className="flex shrink-0 items-center gap-2">
            <Badge variant="outline">
              {searches.length} {searches.length === 1 ? "search" : "searches"}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => void deleteAllSearches()}
              disabled={deletingAll || deletingIds.length > 0}
            >
              {deletingAll ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Delete all
            </Button>
          </div>
        )}
      </header>

      {loading ? (
        <div
          className="grid gap-4 md:grid-cols-2"
          aria-busy="true"
          role="status"
        >
          <SearchHistorySkeleton featured />
          <SearchHistorySkeleton />
          <SearchHistorySkeleton />
        </div>
      ) : loadError ? (
        <div
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive"
          role="alert"
        >
          {loadError}
        </div>
      ) : searches.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-muted/20 px-6 py-12 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border bg-background">
            <ImageIcon
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
          </span>
          <h3 className="mt-4 font-medium">No image searches yet</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            Use the camera search in the header to find skincare products that
            match your photo.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 md:gap-5">
          {searches.map((search, index) => (
            <SearchHistoryCard
              key={search.id}
              search={search}
              featured={index === 0}
              isDeleting={deletingIds.includes(search.id)}
              deletingAll={deletingAll}
              onDelete={deleteSearch}
            />
          ))}
        </div>
      )}
      {actionError && (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {actionError}
        </p>
      )}
    </section>
  );
}

function SearchHistoryCard({
  search,
  featured = false,
  isDeleting,
  deletingAll,
  onDelete,
}: {
  search: SearchHistoryItem;
  featured?: boolean;
  isDeleting: boolean;
  deletingAll: boolean;
  onDelete: (searchId: number) => void;
}) {
  const date = new Date(search.createdAt);
  const products = search.products.slice(0, 3);

  return (
    <article
      className={[
        "group overflow-hidden rounded-2xl border bg-card transition-colors hover:border-primary/30",
        featured &&
          "md:col-span-2 md:grid md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <figure
        className={[
          "relative overflow-hidden bg-muted",
          featured
            ? "aspect-[4/3] md:aspect-auto md:min-h-[300px]"
            : "aspect-[16/9]",
        ].join(" ")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={search.imageUrl}
          alt="Uploaded skin photo"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
        />
        {featured && (
          <Badge className="absolute left-3 top-3 border border-border/70 bg-background text-foreground shadow-sm">
            Most recent
          </Badge>
        )}
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="absolute right-3 top-3 rounded-full border-border bg-background text-destructive shadow-sm hover:bg-destructive hover:text-white"
          aria-label="Delete this search from history"
          title="Delete from history"
          disabled={isDeleting || deletingAll}
          onClick={() => onDelete(search.id)}
        >
          {isDeleting ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="size-4" aria-hidden="true" />
          )}
        </Button>
        <time
          dateTime={search.createdAt}
          className="absolute bottom-3 right-3 rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm"
        >
          {date.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </time>
      </figure>

      <div className="min-w-0 p-4 sm:p-5">
        <p className="line-clamp-3 text-sm leading-6 text-foreground">
          {search.summary ?? "Skin image search"}
        </p>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Top matches
            </h3>
            <span className="text-xs text-muted-foreground">
              {products.length} {products.length === 1 ? "product" : "products"}
            </span>
          </div>

          {products.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {products.map((product) => (
                <Link
                  key={product.id}
                  href={`/product/${product.slug}`}
                  className="group/product min-w-0 overflow-hidden rounded-xl border bg-background transition-colors hover:border-primary/40"
                >
                  <div className="aspect-square overflow-hidden bg-muted">
                    {product.featureImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.featureImage}
                        alt={product.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover/product:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <ImageIcon
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[10px] text-muted-foreground">
                      {product.brand}
                    </p>
                    <p className="mt-0.5 line-clamp-2 min-h-8 text-[11px] font-medium leading-4">
                      {product.title}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-semibold">
                      {product.currency}{" "}
                      {Number(product.price).toLocaleString()}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
              Product matches are no longer available.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function SearchHistorySkeleton({ featured = false }: { featured?: boolean }) {
  return (
    <article
      aria-hidden="true"
      className={[
        "overflow-hidden rounded-2xl border",
        featured &&
          "md:col-span-2 md:grid md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Skeleton
        className={
          featured
            ? "aspect-[4/3] rounded-none md:aspect-auto md:min-h-[300px]"
            : "aspect-[16/9] rounded-none"
        }
      />
      <div className="min-w-0 p-4 sm:p-5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
        <div className="mt-5 mb-2 flex items-center justify-between">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-16" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="overflow-hidden rounded-xl border p-1.5">
              <Skeleton className="aspect-square w-full rounded-lg" />
              <Skeleton className="mt-2 h-3 w-2/3" />
              <Skeleton className="mt-1 h-3 w-full" />
              <Skeleton className="mt-1 h-3 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
