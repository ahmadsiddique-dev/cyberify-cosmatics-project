import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";

export default function Hero() {
  return (
    <section className="overflow-hidden border-b bg-muted/20">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 md:grid-cols-2 md:gap-10 md:py-14 lg:gap-16 lg:py-16">
        <div className="max-w-xl py-4">
          <p className="mb-4 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Skincare, discovered
          </p>
          <h1 className="font-heading text-4xl font-semibold leading-tight text-balance md:text-5xl lg:text-6xl">
            Find the care your skin loves.
          </h1>
          <p className="mt-5 max-w-lg text-balance leading-7 text-muted-foreground md:text-lg">
            From gentle cleansers to targeted serums, discover your next
            everyday favorite.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button
              render={<Link href="/search?tag=Best%20Sellers" />}
              nativeButton={false}
            >
              Shop best sellers
            </Button>
            <Button
              variant="outline"
              render={<Link href="/search?tag=New" />}
              nativeButton={false}
            >
              Explore new arrivals
            </Button>
          </div>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-3xl bg-muted shadow-sm">
          <Image
            src="/hero.jpg"
            alt="Skincare and beauty products displayed together"
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      </div>
    </section>
  );
}
