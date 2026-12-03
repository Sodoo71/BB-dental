"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Stethoscope, ChevronDown, ChevronUp, Sparkles, Shield, HeartHandshake } from "lucide-react";
import { Feedback, useResource, type Entity } from "../erp/ui";
import ServiceBrowser from "./service-browser";

const SIX_CORE_SERVICES = [
  {
    icon: "🩺",
    title: "Үзлэг & Дижитал оношилгоо",
    desc: "Анхан болон давтан үзлэг, дижитал рентген зураг, эмчилгээний иж бүрэн төлөвлөгөө.",
    price: "Үнэ төлбөргүй / Зөвлөгөө",
  },
  {
    icon: "✨",
    title: "Түүш цэвэрлэгээ & Цайруулалт",
    desc: "Шүдний чулуу түүж өнгөлөх (Air-flow), буйлны үрэвсэл намдаах, мэргэжлийн цайруулалт.",
    price: "90,000₮ - 350,000₮",
  },
  {
    icon: "💎",
    title: "Цоорлын ломбо & Сувгийн эмчилгээ",
    desc: "Өндөр чанарын гоо зүйн паалантай ломбо, уян налархай ломбо, сувгийн цэвэрлэгээ.",
    price: "75,000₮ - 210,000₮",
  },
  {
    icon: "👶",
    title: "Хүүхдийн шүдний эмчилгээ",
    desc: "0-12 насны хүүхдийн айдасгүй орчин, сүүн шүдний ломбо, фторт түрхлэг, силант.",
    price: "25,000₮ - 70,000₮",
  },
  {
    icon: "🦷",
    title: "Шүд авалт & Мэс засал",
    desc: "Өвдөлтгүй мэдээ алдуулалт, энгийн болон хүндрэлтэй агт араа авах, буйл тайрах.",
    price: "55,000₮ - 95,000₮",
  },
  {
    icon: "👑",
    title: "Хиймэл шүд, Бүрээс & Имплант",
    desc: "Циркон болон металл шаазан бүрээс, Солонгос Osstem имплант суулгац, шүдэлбэр.",
    price: "450,000₮ - 2,500,000₮",
  },
];

export default function HomeCatalog() {
  const { data, error, loading, retry } = useResource<{
    services: Entity[];
    doctors: Entity[];
  }>("/api/public/catalog");
  const catalog = data || { services: [], doctors: [] };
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
              <h2 id="services-heading">Бидний үзүүлдэг 6 үндсэн чиглэл</h2>
              <p>Олон улсын стандартад нийцсэн чанартай материал, дэвшилтэт технологи.</p>
            </div>
            <Link href="/booking" className="button header-book">
              Шууд цаг авах <ArrowRight size={16} />
            </Link>
          </div>

          <div className="core-services-grid">
            {SIX_CORE_SERVICES.map((s) => (
              <article className="core-service-card" key={s.title}>
                <div className="core-service-icon">{s.icon}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
                <div className="core-service-footer">
                  <span className="core-service-price">{s.price}</span>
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
                      backgroundImage: `url("${d.imageUrl.replace(/["\\\n]/g, "")}")`,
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
