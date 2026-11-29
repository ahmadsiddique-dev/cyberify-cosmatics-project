"use client";

import { PackageIcon } from "lucide-react";

import { getMockAccountData } from "@/lib/mock-account-data";
import { useAuthStore } from "@/store/useAuthStore";

export default function OrdersPage() {
  const user = useAuthStore((state) => state.user);
  const { orders } = getMockAccountData(user?.fullName ?? "Guest");

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Order history</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Recent purchases and delivery status.
          </p>
        </div>
        <PackageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="space-y-3">
        {orders.map((order) => (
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
  );
}
