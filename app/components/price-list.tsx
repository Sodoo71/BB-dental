"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { money } from "@/lib/domain";
import { categorySummaries, type CategoryRow } from "@/lib/service-categories";
import { Feedback, useResource, type Entity } from "../erp/ui";
import "./home/home-mobile.css";
import "./price-list.css";

/** Full price list: sticky search + category chips; booking stays general. */
export default function PriceList() {
  const { data, error, loading, retry } = useResource<{
    services: Entity[];
    categories: CategoryRow[];
    clinic?: Record<string, string>;
  }>("/api/public/catalog");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const services = data?.services ?? [];
  const cats = categorySummaries(data?.categories ?? [], services.map((s) => ({ ...s, price: s.price ?? 0 })));
  const q = query.trim().toLocaleLowerCase();
  const visible = services.filter(
    (s) =>
      (category === "all" || s.categoryId === category || (!s.categoryId && cats.find((c) => c.id === category)?.name === s.category)) &&
      (!q || `${s.name} ${s.category} ${s.description || ""}`.toLocaleLowerCase().includes(q)),
  );
  const groups = cats
    .map((c) => ({ ...c, items: visible.filter((s) => (s.categoryId ? s.categoryId === c.id : s.category === c.name)) }))
    .filter((g) => g.items.length);
  return (
    <div className="public-home price-page">
      <header className="price-head">
        <Link href="/" className="price-back" aria-label="Нүүр хуудас">
          <ArrowLeft size={20} />
        </Link>
        <h1>Үнийн жагсаалт</h1>
      </header>
      <div className="price-sticky">
        <label className="price-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            inputMode="search"
            aria-label="Үйлчилгээ хайх"
            placeholder="Үйлчилгээ хайх…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="price-chips" role="group" aria-label="Ангилал">
          {[{ id: "all", name: "Бүгд" }, ...cats].map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      </div>
      <main className="price-main">
        {error && <Feedback retry={retry}>{error}</Feedback>}
        {loading && <p role="status">Ачаалж байна…</p>}
        {!loading && !error && groups.length === 0 && (
          <p className="public-empty" role="status">
            Тохирох үйлчилгээ олдсонгүй.
          </p>
        )}
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`cat-${g.id}`}>
            <h2 id={`cat-${g.id}`}>{g.name}</h2>
            <ul className="home-price-list">
              {g.items.map((s) => (
                <li key={s.id}>
                  <span>
                    {s.name}
                    {s.description && <small>{s.description}</small>}
                  </span>
                  <strong>{money(s.price ?? 0)}</strong>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="home-sheet-note">Үнэ мэдээллийн зорилготой. Цаг захиалахдаа үйлчилгээ сонгох шаардлагагүй.</p>
      </main>
      <div className="home-sticky-cta price-cta" role="group" aria-label="Шуурхай үйлдэл">
        <Link href="/booking" className="button">
          📅 Цаг авах
        </Link>
        <a href={`tel:+976${(data?.clinic?.phone || "95963531").replace(/\D/g, "").replace(/^976/, "")}`} className="button button-outline">
          📞 Залгах
        </a>
      </div>
    </div>
  );
}
