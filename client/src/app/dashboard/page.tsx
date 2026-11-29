"use client";

import Link from "next/link";
import {
  Clock3Icon,
  MapPinIcon,
  MessageSquareTextIcon,
  PackageIcon,
  UserRoundIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLogout } from "@/hooks/use-logout";
import { getMockAccountData } from "@/lib/mock-account-data";
import { useAuthStore } from "@/store/useAuthStore";

const sections = [
  { id: "profile", label: "Profile", icon: UserRoundIcon },
  { id: "orders", label: "Orders", icon: PackageIcon },
  { id: "addresses", label: "Addresses", icon: MapPinIcon },
  { id: "searches", label: "Search history", icon: Clock3Icon },
  { id: "reviews", label: "Reviews", icon: MessageSquareTextIcon },
];

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const accountData = getMockAccountData(user?.fullName ?? "Guest");

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Your account</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Welcome{user ? `, ${user.fullName.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage your profile and keep track of your skincare activity.
          </p>
        </div>
        <Button variant="outline" onClick={() => void logout()}>
          Sign out
        </Button>
      </header>

      <div className="mb-6 rounded-lg border border-amber-300/60 bg-amber-50/70 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        Sample account activity is shown below for preview. Orders, searches,
        addresses, and reviews are not connected to saved account data yet.
      </div>

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav
          aria-label="Account sections"
          className="flex gap-2 overflow-x-auto pb-2 lg:sticky lg:top-20 lg:h-fit lg:flex-col lg:overflow-visible"
        >
          {sections.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className="flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:border-transparent"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>

        <div className="min-w-0 space-y-8">
          <section id="profile" className="scroll-mt-24 rounded-xl border p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="text-xl font-semibold">Profile</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Account details from your signed-in profile.
              </p>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Full name</dt>
                <dd className="mt-1 font-medium">{user?.fullName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Username</dt>
                <dd className="mt-1 font-medium">{user?.userName ?? "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Email address</dt>
                <dd className="mt-1 font-medium">{user?.email ?? "—"}</dd>
              </div>
            </dl>
          </section>

          <section id="orders" className="scroll-mt-24 rounded-xl border p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Orders</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your recent purchases and delivery status.
                </p>
              </div>
              <PackageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="space-y-3">
              {accountData.orders.map((order) => (
                <article key={order.number} className="rounded-lg bg-muted/50 p-4">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-medium">Order {order.number}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{order.date}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">${order.total.toFixed(2)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{order.status}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {order.items.join(" · ")}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section id="addresses" className="scroll-mt-24 rounded-xl border p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="text-xl font-semibold">Addresses</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Saved delivery addresses.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {accountData.addresses.map((address) => (
                <article key={address.label} className="rounded-lg bg-muted/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium">{address.label}</h3>
                    {address.isDefault && (
                      <span className="rounded-full bg-background px-2 py-1 text-xs text-muted-foreground">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-sm">{address.recipient}</p>
                  {address.lines.map((line) => (
                    <p key={line} className="text-sm text-muted-foreground">{line}</p>
                  ))}
                  <p className="mt-2 text-sm text-muted-foreground">{address.phone}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="searches" className="scroll-mt-24 rounded-xl border p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="text-xl font-semibold">Recent searches</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                A sample of products you have looked for.
              </p>
            </div>
            <ul className="divide-y">
              {accountData.searches.map((search) => (
                <li
                  key={search.query}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="font-medium">{search.query}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{search.date}</p>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {search.matches} products
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section id="reviews" className="scroll-mt-24 rounded-xl border p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="text-xl font-semibold">Reviews</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Product feedback you have shared.
              </p>
            </div>
            <div className="space-y-3">
              {accountData.reviews.map((review) => (
                <article key={review.product} className="rounded-lg bg-muted/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium">{review.product}</h3>
                    <span className="text-sm text-muted-foreground">
                      {review.rating}/5 · {review.date}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{review.comment}</p>
                </article>
              ))}
            </div>
          </section>

          <p className="text-center text-sm text-muted-foreground">
            <Link href="/" className="underline underline-offset-4 hover:text-foreground">
              Continue shopping
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
