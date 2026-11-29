"use client";

import axios from "axios";
import Link from "next/link";
import React from "react";
import {
  ArrowUpRight,
  Check,
  Clock3,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  ScanSearch,
  Sparkles,
  X,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";

type Product = {
  id: number;
  title: string;
  slug: string;
  brand: string;
  price: string;
  currency: string;
  featureImage: string | null;
  similarity?: number;
};

type SearchHistoryItem = {
  id: number;
  imageUrl: string;
  summary: string | null;
  createdAt: string;
  products: Product[];
};

type SearchResponse = {
  searchId: number;
  imageUrl: string;
  summary: string;
  products: Product[];
};

export default function ImageSearch({ active }: { active: boolean }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [file, setFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [history, setHistory] = React.useState<SearchHistoryItem[]>([]);
  const [products, setProducts] = React.useState<Product[]>([]);
  const [summary, setSummary] = React.useState("");
  const [error, setError] = React.useState("");
  const [phase, setPhase] = React.useState<
    "idle" | "uploading" | "analyzing" | "matching" | "success"
  >("idle");
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const submitFileRef = React.useRef<
    ((selected: File) => Promise<void>) | null
  >(null);

  React.useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;

    api
      .get<{ searches: SearchHistoryItem[] }>("/product/searches")
      .then(({ data }) => {
        if (active) setHistory(data.searches);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  React.useEffect(() => {
    return () => {
      if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clearSelection() {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setProducts([]);
    setSummary("");
    setError("");
    setPhase("idle");
  }

  async function refreshHistory() {
    try {
      const { data } = await api.get<{ searches: SearchHistoryItem[] }>(
        "/product/searches"
      );
      setHistory(data.searches);
    } catch {
      // Keep the successful in-panel result if history refresh fails.
    }
  }

  async function submitFile(selected: File) {
    if (!isAuthenticated) return;

    if (!selected.type.startsWith("image/")) {
      setError("Choose a JPG, PNG, or other image file.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError("Image must be 10 MB or smaller.");
      return;
    }

    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);

    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setProducts([]);
    setSummary("");
    setError("");
    setPhase("uploading");

    const formData = new FormData();
    formData.append("searchImage", selected);

    try {
      setPhase("analyzing");
      const { data } = await api.post<SearchResponse>(
        "/product/skincare",
        formData
      );

      setPhase("matching");
      setSummary(data.summary);
      setPreviewUrl(data.imageUrl);
      setProducts(data.products.slice(0, 3));
      setPhase("success");
      void refreshHistory();
    } catch (cause) {
      setPhase("idle");
      setError(
        axios.isAxiosError<{ message?: string }>(cause)
          ? cause.response?.data?.message ??
              "We could not search this image. Please try again."
          : "We could not search this image. Please try again."
      );
    }
  }

  const isWorking =
    phase === "uploading" ||
    phase === "analyzing" ||
    phase === "matching";

  React.useEffect(() => {
    submitFileRef.current = submitFile;
  });

  React.useEffect(() => {
    if (!active || !isAuthenticated || isWorking) return;

    function handlePaste(event: ClipboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea"))
      ) {
        return;
      }

      const imageItem = Array.from(event.clipboardData?.items ?? []).find(
        (item) => item.kind === "file" && item.type.startsWith("image/"),
      );
      const pastedImage = imageItem?.getAsFile();
      if (!pastedImage) return;

      event.preventDefault();
      void submitFileRef.current?.(pastedImage);
    }

    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [active, isAuthenticated, isWorking]);

  if (!isAuthenticated) {
    return (
      <div className="w-full p-3 sm:w-[520px]">
        <div className="relative overflow-hidden rounded-2xl border bg-card p-7 text-center">
          <div className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(circle_at_top,oklch(0.72_0.16_145/0.18),transparent_70%)]" />
          <div className="relative mx-auto flex size-14 items-center justify-center rounded-2xl border bg-background shadow-sm">
            <ScanSearch className="size-6 text-primary" aria-hidden="true" />
          </div>
          <h2 className="relative mt-4 text-lg font-semibold">
            Find products that fit your skin
          </h2>
          <p className="relative mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Sign in to upload a photo and save your visual searches.
          </p>
          <Link
            href="/login?next=/"
            className={buttonVariants({ className: "relative mt-5 w-full" })}
          >
            Sign in to use image search
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-2 sm:w-[520px]">
      <div className="flex items-center justify-between px-1 pb-3 pt-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ScanSearch className="size-4" aria-hidden="true" />
            </span>
            <p className="font-semibold">Visual match</p>
          </div>
          <p className="mt-1 pl-9 text-xs text-muted-foreground">
            Upload skin photo · get 3 matches
          </p>
        </div>
        {phase === "success" ? (
          <span className="flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="size-3" aria-hidden="true" />
            Complete
          </span>
        ) : (
          <span className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground">
            AI search
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const selected = event.target.files?.[0];
          if (selected) void submitFile(selected);
          event.currentTarget.value = "";
        }}
      />

      {phase === "success" ? (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="grid grid-cols-[132px_minmax(0,1fr)]">
            <div className="relative h-32 overflow-hidden bg-muted">
              {previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Uploaded skin search"
                  className="h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="absolute right-2 top-2 size-7 rounded-full"
                aria-label="Search another image"
                onClick={clearSelection}
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </div>

            <div className="flex min-w-0 flex-col justify-between p-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                  Skin analysis
                </p>
                <p className="mt-1 line-clamp-3 text-sm leading-5">
                  {summary}
                </p>
              </div>
              <span className="mt-2 text-xs text-muted-foreground">
                Top 3 visual matches
              </span>
            </div>
          </div>

          {products.length > 0 ? (
            <div className="grid grid-cols-3 gap-px border-t bg-border">
              {products.map((product, index) => (
                <Link
                  key={product.id}
                  href={`/search?q=${encodeURIComponent(product.title)}`}
                  className="group min-w-0 bg-card p-2.5 transition-colors hover:bg-muted/40"
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
                    {product.featureImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.featureImage}
                        alt={product.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <Sparkles className="size-5 text-muted-foreground" />
                      </div>
                    )}
                    {typeof product.similarity === "number" && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-background/90 px-1.5 py-0.5 text-[9px] font-semibold backdrop-blur">
                        {Math.round(product.similarity * 100)}% match
                      </span>
                    )}
                  </div>
                  <p className="mt-2 truncate text-[10px] text-muted-foreground">
                    {product.brand}
                  </p>
                  <p className="mt-0.5 line-clamp-2 min-h-8 text-xs font-medium leading-4">
                    {product.title}
                  </p>
                  <p className="mt-1 text-xs font-semibold">
                    {product.currency} {Number(product.price).toLocaleString()}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="border-t p-5 text-center text-sm text-muted-foreground">
              No close product matches found.
            </div>
          )}

          <div className="flex flex-col-reverse items-stretch justify-between gap-2 border-t p-2.5 sm:flex-row sm:items-center">
            <Link
              href="/profile/searches"
              className="flex min-h-8 items-center justify-center gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:justify-start"
            >
              View search history
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
            <Button
              type="button"
              size="sm"
              onClick={() => inputRef.current?.click()}
              className="w-full sm:w-auto"
            >
              <ImagePlus className="size-3.5" aria-hidden="true" />
              Search another photo
            </Button>
          </div>
        </div>
      ) : (
        <div
          className={[
            "relative min-h-60 overflow-hidden rounded-2xl border-2 border-dashed transition-all",
            dragging
              ? "scale-[0.995] border-primary bg-primary/5"
              : "border-border bg-muted/20",
          ].join(" ")}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            event.preventDefault();
            setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const selected = event.dataTransfer.files[0];
            if (selected) void submitFile(selected);
          }}
        >
          {previewUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected skin photo"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4">
                <div className="min-w-0 text-white">
                  <p className="truncate text-sm font-medium">{file?.name}</p>
                  <p className="mt-0.5 text-xs text-white/70">
                    {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : ""}
                  </p>
                </div>
                {!isWorking && (
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="size-8 shrink-0 rounded-full"
                    aria-label="Remove selected image"
                    onClick={clearSelection}
                  >
                    <X className="size-4" />
                  </Button>
                )}
              </div>
            </>
          ) : (
            <button
              type="button"
              className="flex min-h-60 w-full flex-col items-center justify-center p-6 text-center"
              onClick={() => inputRef.current?.click()}
            >
              <span className="flex size-14 items-center justify-center rounded-2xl border bg-background shadow-sm">
                <ImagePlus className="size-6 text-primary" aria-hidden="true" />
              </span>
              <span className="mt-4 font-semibold">
                Drop or paste a skin photo here
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                or tap to browse · Ctrl+V to paste · JPG, PNG · 10 MB max
              </span>
            </button>
          )}

          {isWorking && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/88 backdrop-blur-md">
              <div className="relative flex size-14 items-center justify-center rounded-full border bg-card shadow-lg">
                <LoaderCircle className="size-6 animate-spin text-primary" />
              </div>
              <p className="mt-3 font-medium">
                {phase === "uploading" && "Preparing photo"}
                {phase === "analyzing" && "Reading skin details"}
                {phase === "matching" && "Finding 3 best matches"}
              </p>
              <div className="mt-3 flex items-center gap-1.5">
                {["uploading", "analyzing", "matching"].map((step, index) => (
                  <span
                    key={step}
                    className={[
                      "h-1.5 rounded-full transition-all",
                      ["uploading", "analyzing", "matching"].indexOf(phase) >= index
                        ? "w-5 bg-primary"
                        : "w-2 bg-border",
                    ].join(" ")}
                  />
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {error && (
        <p className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {history.length > 0 && phase !== "success" && (
        <div className="mt-3 flex items-center gap-2">
          <Clock3 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="flex gap-1.5 overflow-x-auto">
            {history.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPreviewUrl(item.imageUrl);
                  setSummary(item.summary ?? "");
                  setProducts(item.products.slice(0, 3));
                  setPhase("success");
                }}
                className="size-9 shrink-0 overflow-hidden rounded-lg border bg-muted transition hover:-translate-y-0.5 hover:border-primary/50"
                aria-label={`Open search from ${new Date(item.createdAt).toLocaleDateString()}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.imageUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
