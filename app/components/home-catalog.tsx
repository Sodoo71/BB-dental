"use client";

import { cloudinaryUrl } from "@/lib/cloudinary-url";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Stethoscope, ChevronDown, ChevronUp, Sparkles, Shield, HeartHandshake } from "lucide-react";
import { Feedback, useResource, type Entity } from "../erp/ui";
import ServiceBrowser from "./service-browser";
import { money } from "@/lib/domain";
import {
  parseFeaturedServiceIds,
  pickFeaturedServices,
} from "@/lib/featured-services";

export default function HomeCatalog() {
  const { data, error, loading, retry } = useResource<{
    services: Entity[];
    doctors: Entity[];
    clinic?: Record<string, string>;
  }>("/api/public/catalog");
  const catalog = data || { services: [], doctors: [] };
  // «Гол үйлчилгээ» chosen by the admin (Тохиргоо › Нүүр хуудас).
  const featured = pickFeaturedServices(
    catalog.services,
    parseFeaturedServiceIds(data?.clinic?.featuredServiceIds),
  );
  const [showFullCatalog, setShowFullCatalog] = useState(false);

  return (
    <>
      {/* 6 Core Directions */}
      <section
        className="public-services"
        id="services"
        aria-labelledby="services-heading"
      >
        <div className="home-service-catalog">
          <div className="home-service-header">
            <div>
              <p className="eyebrow">ҮНДСЭН ТУСЛАМЖ ҮЙЛЧИЛГЭЭ</p>
              <h2 id="services-heading">Гол үйлчилгээ</h2>
              <p>Олон улсын стандартад нийцсэн чанартай материал, дэвшилтэт технологи.</p>
            </div>
            <Link href="/booking" className="button header-book">
              Шууд цаг авах <ArrowRight size={16} />
            </Link>
          </div>

          <div className="core-services-grid">
            {loading &&
              [0, 1, 2].map((i) => (
                <article className="core-service-card is-loading" key={i} aria-hidden="true" />
              ))}
            {!loading && error && (
              <Feedback retry={retry}>Үйлчилгээг ачаалж чадсангүй.</Feedback>
            )}
            {!loading && !error && featured.length === 0 && (
              <p className="public-empty">Үйлчилгээний мэдээлэл удахгүй нэмэгдэнэ.</p>
            )}
            {featured.map((s) => (
              <article className="core-service-card" key={s.id}>
                {s.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="core-service-image"
                    src={cloudinaryUrl(s.imageUrl, { width: 960, height: 600 })}
                    alt=""
                    width={480}
                    height={300}
                    loading="lazy"
                  />
                ) : (
                  <div className="core-service-icon" aria-hidden="true">
                    <Stethoscope size={26} />
                  </div>
                )}
                <small className="core-service-category">{s.category}</small>
                <h3>{s.name}</h3>
                {s.description && <p>{s.description}</p>}
                <div className="core-service-footer">
                  <span className="core-service-price">{money(s.price ?? 0)}-аас</span>
                  <Link href="/booking" className="core-service-link">
                    Цаг авах →
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {/* Toggle Button for Full 79 Services */}
          <div className="full-catalog-toggle-wrapper">
            <button
              type="button"
              className="button-full-tariff"
              onClick={() => setShowFullCatalog(!showFullCatalog)}
              aria-expanded={showFullCatalog}
            >
              <span>↗ Үнийн дэлгэрэнгүй тариф харах ({catalog.services.length} үйлчилгээ)</span>
              {showFullCatalog ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </div>

          {showFullCatalog && (
            <div className="expanded-full-catalog" id="full-tariff">
              <div className="expanded-catalog-intro">
                <h4>Үйлчилгээний үнийн тариф</h4>
                <p>Хайлт хийх эсвэл ангиллаар шүүж харна уу. Үнэ нь мэдээллийн зорилготой; цаг захиалахдаа үйлчилгээ сонгох шаардлагагүй.</p>
              </div>
              {error ? (
                <Feedback retry={retry}>Үйлчилгээг ачаалж чадсангүй.</Feedback>
              ) : (
                <ServiceBrowser services={catalog.services} loading={loading} />
              )}
            </div>
          )}
        </div>
      </section>

      {/* Doctors Section */}
      <section className="public-doctors" id="doctors">
        <div className="section-heading">
          <p className="eyebrow">МАНАЙ БАГ</p>
          <h2>Таны төлөө мэргэжлийн эмч нар</h2>
          <p>Эрүүл, сайхан инээмсэглэлийг бүтээх туршлагатай эмч нарын баг.</p>
        </div>
        <div className="public-doctor-grid">
          {catalog.doctors.length ? (
            catalog.doctors.map((d) => (
              <article className="public-doctor-card" key={d.id}>
                {d.imageUrl ? (
                  <div
                    className="doctor-photo"
                    style={{
                      backgroundImage: `url("${cloudinaryUrl(d.imageUrl, { width: 640, height: 640 }).replace(/["\\\n]/g, "")}")`,
                    }}
                    role="img"
                    aria-label={d.name}
                  />
                ) : (
                  <div className="doctor-placeholder">
                    <Stethoscope size={43} />
                  </div>
                )}
                <h3>{d.name}</h3>
                <small>{d.specialty}</small>
                <p>{d.bio || "Шүдний ерөнхий болон нарийн мэргэжлийн тусламж үйлчилгээ."}</p>
                <Link
                  className="button button-doctor-book"
                  href={`/booking?doctor=${encodeURIComponent(d.id)}`}
                >
                  Энэ эмчид цаг авах <ArrowRight size={16} />
                </Link>
              </article>
            ))
          ) : (
            <p className="public-empty">
              {loading
                ? "Эмчийн мэдээлэл ачаалж байна…"
                : error
                  ? "Эмчийн мэдээлэл ачаалж чадсангүй."
                  : "Эмчийн мэдээлэл удахгүй нэмэгдэнэ."}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
