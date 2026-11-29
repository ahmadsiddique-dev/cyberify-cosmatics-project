import { Suspense } from "react";

import { Footer } from "@/app/_components/Footer";
import { Header } from "@/app/_components/Header";
import SearchExperience from "./search-experience";

export default function SearchPage() {
  return (
    <>
      <Header />
      <main className="grow">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-16 text-muted-foreground">
              Loading products...
            </div>
          }
        >
          <SearchExperience />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
