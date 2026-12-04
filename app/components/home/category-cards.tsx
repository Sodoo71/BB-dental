"use client";

import { useState } from "react";
import Link from "next/link";
import { Stethoscope } from "lucide-react";
import { money } from "@/lib/domain";
import { cloudinaryUrl } from "@/lib/cloudinary-url";
import { categorySummaries, type CategoryRow } from "@/lib/service-categories";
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
  const cards = categorySummaries(categories, services.map((s) => ({ ...s, price: s.price ?? 0 })));
  const current = cards.find((c) => c.id === open);
  const list = current
    ? services.filter((s) => (s.categoryId ? s.categoryId === current.id : s.category?.trim() === current.name))
    : [];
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
            <strong>{c.name}</strong>
            {c.description && <span className="home-category-desc">{c.description}</span>}
            {c.minPrice !== null && <span className="home-category-price">{money(c.minPrice)}-аас эхлэн</span>}
          </button>
        ))}
      </div>
      <BottomSheet open={Boolean(current)} title={current?.name ?? ""} onClose={() => setOpen(null)}
        footer={
          <Link href="/booking" className="button">
            📅 Цаг авах
          </Link>
        }
      >
        {current?.description && <p className="home-sheet-desc">{current.description}</p>}
        <ul className="home-price-list">
          {list.map((s) => (
            <li key={s.id}>
              <span>{s.name}</span>
              <strong>{money(s.price ?? 0)}</strong>
            </li>
          ))}
        </ul>
        <p className="home-sheet-note">Цаг захиалахдаа үйлчилгээ сонгох шаардлагагүй. Эмч үзлэгийн үеэр зөвлөнө.</p>
      </BottomSheet>
    </>
  );
}
