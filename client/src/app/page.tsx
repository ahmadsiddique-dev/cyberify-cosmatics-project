import { Header } from "./_components/Header";
import { Footer } from "./_components/Footer";
import Hero from "./_components/Hero";
import ProductListOne from "./_components/ProductListOne";

export default function HomePage() {
  return (
    <>
      <Header />
      <main className="grow">
        <Hero />
        <ProductListOne personalize />
        <ProductListOne
          tag="New"
          eyebrow="Just added"
          title="New skincare arrivals"
          description="Discover the latest additions to our skincare collection."
        />
        <ProductListOne
          tag="Face Serum"
          eyebrow="Targeted care"
          title="Serums for your routine"
          description="Explore focused formulas for hydration, texture, and tone."
        />
      </main>
      <Footer />
    </>
  );
}
