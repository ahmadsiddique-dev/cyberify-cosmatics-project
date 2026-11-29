"use client";

import React from "react";
import Link from "next/link";
import { Clock3Icon, ImageIcon, LoaderCircle, Sparkles } from "lucide-react";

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
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    let active = true;

    api
      .get<{ searches: SearchHistoryItem[] }>("/product/searches")
      .then(({ data }) => {
        if (active) setSearches(data.searches);
      })
      .catch(() => {
        if (active) setError("Unable to load your image searches.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Image search history</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Your recent visual skincare searches and top matches.
          </p>
        </div>
        <Clock3Icon className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>

      {loading ? (
        <div className="flex min-h-44 items-center justify-center text-muted-foreground">
          <LoaderCircle className="size-5 animate-spin" aria-label="Loading search history" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
          {error}
        </div>
      ) : searches.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <ImageIcon className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
          <h3 className="mt-3 font-medium">No image searches yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Use the camera search in the header to find matching products.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {searches.map((search) => (
            <article key={search.id} className="overflow-hidden rounded-xl border">
              <div className="grid sm:grid-cols-[180px_minmax(0,1fr)]">
                <div className="h-44 bg-muted sm:h-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={search.imageUrl}
                    alt="Previous skin image search"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="line-clamp-2 text-sm font-medium">
                      {search.summary ?? "Skin image search"}
                    </p>
                    <time className="shrink-0 text-xs text-muted-foreground">
                      {new Date(search.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </time>
                  </div>

                  {search.products.length > 0 ? (
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {search.products.map((product) => (
                        <Link
                          key={product.id}
                          href={`/search?q=${encodeURIComponent(product.title)}`}
                          className="group min-w-0 overflow-hidden rounded-lg border transition hover:border-primary/40"
                        >
                          <div className="aspect-square overflow-hidden bg-muted">
                            {product.featureImage ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={product.featureImage}
                                alt={product.title}
                                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center">
                                <Sparkles className="size-4 text-muted-foreground" />
                              </div>
                            )}
                          </div>
                          <div className="p-2">
                            <p className="truncate text-[10px] text-muted-foreground">
                              {product.brand}
                            </p>
                            <p className="mt-0.5 line-clamp-2 min-h-8 text-xs font-medium leading-4">
                              {product.title}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-muted-foreground">
                      Product matches are no longer available.
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
