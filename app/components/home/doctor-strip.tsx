"use client";

import Link from "next/link";
import { Stethoscope } from "lucide-react";
import { cloudinaryUrl } from "@/lib/cloudinary-url";
import type { Entity } from "../../erp/ui";

/** Doctors: horizontally scrolling cards on phones, a grid on desktop. */
export default function DoctorStrip({ doctors, loading }: { doctors: Entity[]; loading: boolean }) {
  if (!loading && doctors.length === 0) return <p className="public-empty">Эмчийн мэдээлэл удахгүй нэмэгдэнэ.</p>;
  return (
    <div className="home-doctors" role="list">
      {loading && [0, 1, 2].map((i) => <span key={i} className="home-doctor is-loading" aria-hidden="true" />)}
      {doctors.map((d) => (
        <article key={d.id} className="home-doctor" role="listitem">
          {d.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cloudinaryUrl(String(d.imageUrl), { width: 400, height: 400 })}
              alt={String(d.name)}
              width={200}
              height={200}
              loading="lazy"
            />
          ) : (
            <span className="home-doctor-placeholder" aria-hidden="true">
              <Stethoscope size={36} />
            </span>
          )}
          <h3>{d.name}</h3>
          <small>{d.specialty}</small>
          {d.bio && <p>{String(d.bio)}</p>}
          <Link className="button" href={`/booking?doctor=${encodeURIComponent(String(d.id))}`}>
            Цаг авах
          </Link>
        </article>
      ))}
    </div>
  );
}
