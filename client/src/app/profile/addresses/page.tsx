"use client";

import { MapPinIcon } from "lucide-react";

import { getMockAccountData } from "@/lib/mock-account-data";
import { useAuthStore } from "@/store/useAuthStore";

export default function AddressesPage() {
  const user = useAuthStore((state) => state.user);
  const { addresses } = getMockAccountData(user?.fullName ?? "Guest");

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Saved addresses</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Delivery addresses for your orders.
          </p>
        </div>
        <MapPinIcon className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {addresses.map((address) => (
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
              <p key={line} className="text-sm text-muted-foreground">
                {line}
              </p>
            ))}
            <p className="mt-2 text-sm text-muted-foreground">{address.phone}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
