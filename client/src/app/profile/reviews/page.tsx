"use client";

import { MessageSquareTextIcon } from "lucide-react";

import { getMockAccountData } from "@/lib/mock-account-data";
import { useAuthStore } from "@/store/useAuthStore";

export default function ReviewsPage() {
  const user = useAuthStore((state) => state.user);
  const { reviews } = getMockAccountData(user?.fullName ?? "Guest");

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Your reviews</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Product feedback you have shared.
          </p>
        </div>
        <MessageSquareTextIcon
          className="size-5 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
      <div className="space-y-3">
        {reviews.map((review) => (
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
  );
}
