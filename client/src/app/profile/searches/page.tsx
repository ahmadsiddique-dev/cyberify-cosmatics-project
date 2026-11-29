"use client";

import { Clock3Icon } from "lucide-react";

import { getMockAccountData } from "@/lib/mock-account-data";
import { useAuthStore } from "@/store/useAuthStore";

export default function SearchesPage() {
  const user = useAuthStore((state) => state.user);
  const { searches } = getMockAccountData(user?.fullName ?? "Guest");

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Search history</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Products you have recently looked for.
          </p>
        </div>
        <Clock3Icon className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <ul className="divide-y">
        {searches.map((search) => (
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
  );
}
