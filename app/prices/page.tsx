import { Suspense } from "react";
import type { Metadata } from "next";
import PriceList from "../components/price-list";

export const metadata: Metadata = {
  title: "Үнийн жагсаалт | BB Dental Clinic",
  description: "Шүдний эмнэлгийн үйлчилгээний үнийн жагсаалт: хайлт, ангиллаар шүүх.",
};

export default function PricesPage() {
  return (
    <Suspense fallback={<div className="erp-loading">Ачаалж байна…</div>}>
      <PriceList />
    </Suspense>
  );
}
