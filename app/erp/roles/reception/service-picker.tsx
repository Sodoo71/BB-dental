"use client";

import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { money } from "@/lib/domain";
import { useResource, type Entity } from "../../ui";

/**
 * Fast service picker for the POS: search, the services billed most often in
 * the last 30 days, and the whole list by category on demand. Prices are shown for reference; the
 * server prices every line from the database.
 */
export default function ServicePicker({
  services,
  onAdd,
  disabled,
}: {
  services: Entity[];
  onAdd: (service: Entity, quantity: number) => void;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const recent = useResource<{ serviceIds: string[] }>(
    "/api/reception/recent-services",
  );
  const categories = [
    ...new Set(services.map((s) => s.category || "Бусад")),
  ].sort();
  const q = search.trim().toLocaleLowerCase();
  const filtered = services.filter(
    (s) =>
      (!category || (s.category || "Бусад") === category) &&
      (!q || `${s.name} ${s.category || ""}`.toLocaleLowerCase().includes(q)),
  );
  const recentServices = (recent.data?.serviceIds ?? [])
    .map((id) => services.find((s) => s.id === id))
    .filter((s): s is Entity => Boolean(s))
    .slice(0, 5);

  function add(service: Entity) {
    onAdd(service, 1);
    setSearch("");
  }

  return (
    <div className="service-picker">
      {recentServices.length > 0 && !q && !category && (
        <div className="service-picker-recent">
          <span>Түгээмэл</span>
          {recentServices.map((s) => (
            <button
              type="button"
              key={s.id}
              className="service-chip"
              disabled={disabled}
              onClick={() => add(s)}
            >
              <Plus size={14} aria-hidden="true" /> {s.name}
            </button>
          ))}
        </div>
      )}
      <div className="service-picker-controls">
        <label className="services-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Үйлчилгээ хайх"
            placeholder="Үйлчилгээ нэмэх: нэрээр хайх"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {!q && (
        <button
          type="button"
          className="co-link service-picker-all"
          aria-expanded={browsing}
          onClick={() => {
            setBrowsing(!browsing);
            setCategory("");
          }}
        >
          {browsing
            ? "Жагсаалт хаах"
            : `Бүх үйлчилгээ харах (${services.length})`}
        </button>
      )}
      {(q || browsing) && (
        <>
          <div
            className="service-picker-categories"
            role="group"
            aria-label="Ангилал"
          >
            <button
              type="button"
              className={`service-chip ${!category ? "is-active" : ""}`}
              aria-pressed={!category}
              onClick={() => setCategory("")}
            >
              Бүгд
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                className={`service-chip ${category === c ? "is-active" : ""}`}
                aria-pressed={category === c}
                onClick={() => setCategory(category === c ? "" : c)}
              >
                {c}
              </button>
            ))}
          </div>
          <ul
            className="service-picker-list"
            aria-label="Үйлчилгээний жагсаалт"
          >
            {filtered.slice(0, 40).map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => add(s)}
                  aria-label={`${s.name} нэмэх · ${money(s.price || 0)}`}
                >
                  <span>
                    <strong>{s.name}</strong>
                    <small>{s.category}</small>
                  </span>
                  <span className="service-picker-price">
                    {money(s.price || 0)}
                  </span>
                  <Plus size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="service-picker-empty">
                Тохирох үйлчилгээ олдсонгүй.
              </li>
            )}
          </ul>
          {filtered.length > 40 && (
            <p className="service-picker-more">
              {filtered.length - 40} илүү үр дүн — хайлтаа нарийсгана уу.
            </p>
          )}
        </>
      )}
    </div>
  );
}
