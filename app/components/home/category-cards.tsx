"use client";

import { useState } from "react";
import { Stethoscope } from "lucide-react";
import { cloudinaryUrl } from "@/lib/cloudinary-url";
import { categorySummaries, displayCategoryName, summarizeServiceNames, type CategoryRow } from "@/lib/service-categories";
import BottomSheet from "../../erp/shared/bottom-sheet";
import type { Entity } from "../../erp/ui";

/**
 * Services at a glance: one card per category (2 columns on phones, 3 on
 * desktop) with «-аас эхлэн» price. Tapping opens that category's services
 * and prices in a bottom sheet. Booking never asks for a service.
 */
export default function CategoryCards({
  categories,
  services,
  loading,
}: {
  categories: CategoryRow[];
  services: Entity[];
  loading: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const cards = categorySummaries(categories, services);
  const current = cards.find((c) => c.id === open);
  const servicesOf = (c: { id: string; name: string }) =>
    services.filter((s) => (s.categoryId ? s.categoryId === c.id : s.category?.trim() === c.name));
  const summary = current ? summarizeServiceNames(servicesOf(current).map((s) => String(s.name ?? ""))) : [];
  return (
    <>
      <div className="home-categories">
        {loading &&
          [0, 1, 2, 3].map((i) => <span key={i} className="home-category is-loading" aria-hidden="true" />)}
        {cards.map((c) => (
          <button key={c.id} type="button" className="home-category" onClick={() => setOpen(c.id)}>
            {c.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cloudinaryUrl(c.imageUrl, { width: 480, height: 300 })}
                alt=""
                width={240}
                height={150}
                loading="lazy"
                sizes="(max-width: 640px) 45vw, 30vw"
              />
            ) : (
              <span className="home-category-icon" aria-hidden="true">
                {c.icon || <Stethoscope size={24} />}
              </span>
            )}
            <strong>{displayCategoryName(c.name)}</strong>
            {c.description && <span className="home-category-desc">{c.description}</span>}
            <span className="home-category-more">
              {summarizeServiceNames(servicesOf(c).map((s) => String(s.name ?? ""))).length} төрөл →
            </span>
          </button>
        ))}
      </div>
      <BottomSheet open={Boolean(current)} title={current ? displayCategoryName(current.name) : ""} onClose={() => setOpen(null)}
        footer={
          <a href="#booking" className="button" onClick={() => setOpen(null)}>
            📅 Цаг авах
          </a>
        }
      >
        {current?.description && <p className="home-sheet-desc">{current.description}</p>}
        <ul className="home-service-summary">
          {summary.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <p className="home-sheet-note">Үнэ, эмчилгээний төлөвлөгөөг эмч үзлэгийн үеэр тайлбарлана. Цаг захиалахдаа юу үзүүлэхээ л сонгоход хангалттай.</p>
      </BottomSheet>
    </>
  );
}
