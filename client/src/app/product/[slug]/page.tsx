"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import axios from "axios";
import { HeartIcon } from "lucide-react";

import ProductListOne from "@/app/_components/ProductListOne";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

type ProductDetails = {
  title: string;
  description: string;
  brand: string;
  currency: string;
  available: boolean | null;
  price: string;
  images: string[] | null;
  featureImage: string | null;
};

type ProductResponse = {
  product: ProductDetails;
};

export default function ProductPage() {
  return (
    <main>
      <Suspense fallback={<ProductDetailsSkeleton />}>
        <ProductDetailsBySlug />
      </Suspense>
      <ProductListOne />
    </main>
  );
}

function ProductDetailsBySlug() {
  const { slug } = useParams<{ slug: string }>();

  return <ProductDetailsView key={slug} slug={slug} />;
}

function ProductDetailsView({ slug }: { slug: string }) {
  const [product, setProduct] = useState<ProductDetails | null>(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadProduct() {
      setIsLoading(true);
      setError(null);

      try {
        const { data } = await api.get<ProductResponse>(
          `/product/item/${encodeURIComponent(slug)}`
        );
        if (active) setProduct(data.product);
      } catch (loadError) {
        if (!active) return;
        setProduct(null);
        setError(
          axios.isAxiosError<{ message?: string }>(loadError)
            ? loadError.response?.data?.message ??
                "We couldn't load this product. Please try again."
            : loadError instanceof Error
              ? loadError.message
              : "We couldn't load this product. Please try again."
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadProduct();
    return () => {
      active = false;
    };
  }, [slug]);

  if (isLoading) {
    return <ProductDetailsSkeleton />;
  }

  if (!product) {
    return (
      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="mx-auto max-w-lg text-center">
          <h1 className="font-heading text-2xl font-semibold">
            We couldn&apos;t find that product
          </h1>
          <p className="mt-3 text-sm text-muted-foreground" role="alert">
            {error ?? "This product may no longer be available."}
          </p>
          <Button
            className="mt-6"
            render={<Link href="/product" />}
            nativeButton={false}
          >
            Browse products
          </Button>
        </div>
      </section>
    );
  }

  const images = Array.from(
    new Set(
      [product.featureImage, ...(product.images ?? [])].filter(
        (image): image is string =>
          typeof image === "string" && image.trim().length > 0
      )
    )
  );
  const price = Number(product.price);
  const formattedPrice = Number.isFinite(price)
    ? new Intl.NumberFormat("en-PK", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(price)
    : product.price;

  return (
    <section className="py-10 lg:pt-20">
      <div className="mx-auto max-w-7xl px-4">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.72fr)] lg:gap-10">
          <div className="flex flex-col-reverse gap-3 md:grid md:grid-cols-[88px_minmax(0,1fr)] md:gap-4">
            {images.length > 0 && (
              <div className="flex gap-2 overflow-x-auto md:flex-col md:overflow-x-visible">
                {images.map((image, index) => (
                  <button
                    key={image}
                    type="button"
                    aria-label={`View product image ${index + 1}`}
                    aria-pressed={selectedImage === index}
                    onClick={() => setSelectedImage(index)}
                    className={`relative size-20 shrink-0 overflow-hidden rounded-lg border-2 transition-colors md:size-[88px] ${
                      selectedImage === index
                        ? "border-foreground"
                        : "border-border hover:border-muted-foreground"
                    }`}
                  >
                    <Image
                      fill
                      sizes="88px"
                      src={image}
                      alt=""
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <figure className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
              {images[selectedImage] ? (
                <Image
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, (max-width: 1280px) 60vw, 700px"
                  src={images[selectedImage]}
                  alt={product.title}
                  className="object-cover"
                />
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted-foreground">
                  No product image available
                </div>
              )}
            </figure>
          </div>

          <div className="flex flex-col gap-6 lg:pt-1">
            <div>
              <p className="text-sm font-medium text-muted-foreground">
                {product.brand}
              </p>
              <h1 className="mt-2 font-heading text-3xl leading-tight md:text-4xl">
                {product.title}
              </h1>
              <Badge
                variant={product.available ? "secondary" : "outline"}
                className="mt-4"
              >
                {product.available ? "In stock" : "Out of stock"}
              </Badge>
            </div>

            <div className="border-y border-border py-5">
              <p className="text-3xl font-semibold tabular-nums">
                {product.currency} {formattedPrice}
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold">Product details</h2>
              <ProductDescription description={product.description} />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" size="lg" className="sm:flex-1">
                <HeartIcon />
                Add to Favorites
              </Button>
              <Button size="lg" className="sm:flex-1" disabled={!product.available}>
                {product.available ? "Add to Cart" : "Out of Stock"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProductDetailsSkeleton() {
  return (
    <section className="py-10 lg:pt-20" aria-busy="true">
      <span className="sr-only" role="status">
        Loading product details
      </span>
      <div className="mx-auto max-w-7xl px-4">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.72fr)] lg:gap-10">
          <div className="flex flex-col-reverse gap-3 md:grid md:grid-cols-[88px_minmax(0,1fr)] md:gap-4">
            <div className="flex gap-2 overflow-hidden md:flex-col">
              {Array.from({ length: 3 }, (_, index) => (
                <Skeleton
                  key={index}
                  className="size-20 shrink-0 rounded-lg md:size-[88px]"
                />
              ))}
            </div>
            <Skeleton className="aspect-square w-full rounded-2xl" />
          </div>
          <div className="space-y-6 lg:pt-1">
            <div className="space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-9 w-4/5" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="border-y border-border py-5">
              <Skeleton className="h-9 w-40" />
            </div>
            <div className="space-y-3">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-4/5" />
            </div>
            <div className="flex gap-3">
              <Skeleton className="h-11 flex-1 rounded-lg" />
              <Skeleton className="h-11 flex-1 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

type DescriptionSectionKind =
  | "overview"
  | "benefits"
  | "usage"
  | "ingredients"
  | "notes";

type DescriptionSection = {
  kind: DescriptionSectionKind;
  content: string[];
};

const DESCRIPTION_HEADINGS: Record<string, DescriptionSectionKind> = {
  brief: "overview",
  description: "overview",
  "product description": "overview",
  "product intro": "overview",
  "product overview": "overview",
  overview: "overview",
  "what it is": "overview",
  benefits: "benefits",
  benefit: "benefits",
  "key benefits": "benefits",
  "product benefits": "benefits",
  "product features": "benefits",
  "benefits you ll love": "benefits",
  "how to use": "usage",
  usage: "usage",
  use: "usage",
  directions: "usage",
  steps: "usage",
  ingredients: "ingredients",
  "key ingredients": "ingredients",
  "active ingredients": "ingredients",
  "full ingredients": "ingredients",
  "full ingredients highlights": "ingredients",
  "what s inside": "ingredients",
  note: "notes",
  notes: "notes",
  caution: "notes",
  cautions: "notes",
  warning: "notes",
  warnings: "notes",
  "safety information": "notes",
};

const DESCRIPTION_SECTION_TITLES: Record<DescriptionSectionKind, string> = {
  overview: "Overview",
  benefits: "Benefits",
  usage: "How to use",
  ingredients: "Ingredients",
  notes: "Important notes",
};

function ProductDescription({ description }: { description: string }) {
  const sections = parseProductDescription(description);

  if (sections.length === 0) {
    return (
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        No product description is available.
      </p>
    );
  }

  return (
    <div className="mt-4 space-y-5">
      {sections.map((section, index) => {
        const title = DESCRIPTION_SECTION_TITLES[section.kind];

        if (section.kind === "benefits") {
          return (
            <section key={`${section.kind}-${index}`}>
              <h3 className="text-sm font-semibold">{title}</h3>
              <ul className="mt-2 space-y-2">
                {section.content.map((item, itemIndex) => (
                  <li
                    key={`${itemIndex}-${item}`}
                    className="flex items-start gap-2.5 text-sm leading-6 text-muted-foreground"
                  >
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/70" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        }

        if (section.kind === "usage") {
          return (
            <section key={`${section.kind}-${index}`}>
              <h3 className="text-sm font-semibold">{title}</h3>
              <ol className="mt-2 space-y-2 pl-5 text-sm leading-6 text-muted-foreground marker:font-medium marker:text-foreground">
                {section.content.map((step, stepIndex) => (
                  <li key={`${stepIndex}-${step}`}>{step}</li>
                ))}
              </ol>
            </section>
          );
        }

        if (section.kind === "notes") {
          return (
            <section
              key={`${section.kind}-${index}`}
              className="rounded-lg border-s-2 border-border bg-muted/40 px-4 py-3"
            >
              <h3 className="text-sm font-semibold">{title}</h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-6 text-muted-foreground">
                {section.content.map((note, noteIndex) => (
                  <li key={`${noteIndex}-${note}`}>{note}</li>
                ))}
              </ul>
            </section>
          );
        }

        return (
          <section key={`${section.kind}-${index}`}>
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
              {section.content.join("\n")}
            </p>
          </section>
        );
      })}
    </div>
  );
}

function parseProductDescription(description: string): DescriptionSection[] {
  const sections: DescriptionSection[] = [];
  let currentSection: DescriptionSection | undefined;

  for (const rawLine of description.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line) {
      continue;
    }

    const headingMatch = line.match(/^([^:]{1,48}):\s*(.*)$/);
    const candidate = (headingMatch?.[1] ?? line)
      .replace(/^[^\p{L}\p{N}]+\s*/u, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const kind =
      DESCRIPTION_HEADINGS[candidate] ??
      (candidate.includes("ingredient")
        ? "ingredients"
        : candidate.includes("benefit") ||
            candidate.includes("feature") ||
            candidate.startsWith("why ") ||
            candidate.startsWith("what makes")
          ? "benefits"
          : null);

    if (kind) {
      currentSection = { kind, content: [] };
      sections.push(currentSection);

      const inlineContent = headingMatch?.[2].trim();
      if (inlineContent) {
        currentSection.content.push(
          inlineContent.replace(/^(?:[•*-]|\d+[.)])\s*/, "")
        );
      }
      continue;
    }

    const content = line.replace(/^(?:[•*-]|\d+[.)])\s*/, "");
    if (!currentSection) {
      currentSection = { kind: "overview", content: [] };
      sections.push(currentSection);
    }
    currentSection.content.push(content);
  }

  return sections.filter((section) => section.content.length > 0);
}
