"use client";

import { Suspense, useState } from "react";
import { Clock, MapPin, Menu, Phone, X } from "lucide-react";
import Hero from "./home/Hero";
import CategoryCards from "./home/category-cards";
import DoctorStrip from "./home/doctor-strip";
import PublicClinic from "./public-clinic";
import { ClinicLogo } from "./clinic-branding";
import { STAFF_LOGIN_LABEL } from "./site-copy";
import { useResource, type Entity } from "../erp/ui";
import type { CategoryRow } from "@/lib/service-categories";
import "./home/home-mobile.css";

type Catalog = {
  clinic?: Record<string, string>;
  services: Entity[];
  categories: CategoryRow[];
  doctors: Entity[];
};

function Brand({ name = "BB Dental Clinic" }: { name?: string }) {
  return (
    <a href="#home" className="brand" aria-label={`${name} нүүр хуудас`}>
      <ClinicLogo width={60} height={60} alt="" className="brand-logo" />
      <span>
        <span className="brand-name">{name}</span>
        <span className="brand-caption">CLINIC &amp; CARE</span>
      </span>
    </a>
  );
}

function SectionHead({ id, eyebrow, title, text }: { id: string; eyebrow: string; title: string; text?: string }) {
  return (
    <header className="home-head">
      <p className="home-head-eyebrow">{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      {text && <p className="home-head-text">{text}</p>}
    </header>
  );
}

/**
 * Public home (mobile-first): hero carousel, service categories, doctors,
 * general booking and a 4-column footer. Every text and image comes from
 * the admin CMS (Тохиргоо › Нүүр хуудас / Эмнэлгийн мэдээлэл).
 */
export default function HomePage() {
  const { data, loading } = useResource<Catalog>("/api/public/catalog");
  const clinic = data?.clinic ?? {};
  const [menuOpen, setMenuOpen] = useState(false);
  const name = clinic.clinicName || "BB Dental Clinic";
  const phone = clinic.phone || "9596-3531";
  const tel = `tel:+976${phone.replace(/\D/g, "").replace(/^976/, "")}`;
  const whyUs = (clinic.whyUs || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(clinic.address || name)}`;
  const nav = [
    ["#services", "Үйлчилгээ"],
    ["#doctors", "Эмч нар"],
    ["#booking", "Цаг захиалга"],
    ["#contact", "Холбоо барих"],
  ] as const;

  return (
    <div className="public-home home-v3">
      <header className="site-header">
        <div className="header-inner">
          <Brand name={name} />
          <button
            className="menu-toggle"
            aria-label={menuOpen ? "Цэс хаах" : "Цэс нээх"}
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          <nav id="main-nav" className={`main-nav ${menuOpen ? "is-open" : ""}`} aria-label="Үндсэн цэс">
            {nav.map(([href, label]) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)}>
                {label}
              </a>
            ))}
            <a href="/login" className="mobile-staff-link">
              {STAFF_LOGIN_LABEL}
            </a>
          </nav>
          <div className="header-actions">
            <a className="staff-access" href="/login">
              {STAFF_LOGIN_LABEL}
            </a>
            <a href={tel} className="phone-link header-phone-btn">
              <Phone size={18} aria-hidden="true" />
              <span>+976 {phone}</span>
            </a>
            <a href="#booking" className="button header-book">
              Цаг авах
            </a>
          </div>
        </div>
      </header>

      <main>
        <Hero clinicName={name} title={clinic.heroTitle} subtitle={clinic.heroSubtitle} imageUrl={clinic.heroImageUrl} />

        <section className="home-section" id="services" aria-labelledby="services-heading">
          <SectionHead
            id="services-heading"
            eyebrow="Үйлчилгээ"
            title="Танд тохирох үйлчилгээ"
            text="Манай эмнэлэгт үзүүлдэг үндсэн үйлчилгээнүүд. Ангилал дээр дарж дэлгэрэнгүйг харна уу."
          />
          <CategoryCards categories={data?.categories ?? []} services={data?.services ?? []} loading={loading} />
        </section>

        <section className="home-section home-section-tint" id="doctors" aria-labelledby="doctors-heading">
          <SectionHead id="doctors-heading" eyebrow="Манай эмч нар" title="Эмчтэйгээ танилцаарай" />
          <DoctorStrip doctors={data?.doctors ?? []} loading={loading} />
        </section>

        {whyUs.length > 0 && (
          <section className="home-section" aria-labelledby="why-heading">
            <SectionHead id="why-heading" eyebrow={name} title="Яагаад бид" />
            <ul className="home-why">
              {whyUs.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="home-section home-booking" id="booking" aria-labelledby="booking-heading">
          <SectionHead
            id="booking-heading"
            eyebrow="Онлайн цаг захиалга"
            title="Үзлэгийн цагаа захиалаарай"
            text="Эмч, өдөр, цагаа сонгоод үзлэгийн цагаа баталгаажуулаарай."
          />
          <div className="home-booking-card">
            <Suspense fallback={<div className="erp-loading">Цаг захиалга ачаалж байна…</div>}>
              <PublicClinic embedded />
            </Suspense>
          </div>
        </section>
      </main>

      <footer className="site-footer" id="contact">
        <div className="footer-inner">
          <div className="footer-grid">
            <div className="footer-about">
              <Brand name={name} />
              <p>
                {clinic.footerDescription ||
                  "Танд болон таны гэр бүлд чанартай, сэтгэл ханамжтай шүдний тусламж үйлчилгээг үзүүлэхэд бид бэлэн байна."}
              </p>
            </div>
            <div className="footer-hours">
              <h2>{clinic.footerHoursTitle || "Цагийн хуваарь"}</h2>
              <p>
                <Clock size={18} aria-hidden="true" />
                <span>{clinic.hours || "Даваа - Баасан: 09:00 - 19:00 | Бямба - Ням: 10:00 - 18:00"}</span>
              </p>
            </div>
            <div className="footer-contact">
              <h2>{clinic.footerContactTitle || "Холбоо барих"}</h2>
              <a href={tel}>
                <Phone size={18} aria-hidden="true" /> +976 {phone}
              </a>
              {clinic.email && (
                <a className="email" href={`mailto:${clinic.email}`}>
                  {clinic.email}
                </a>
              )}
              {clinic.address && (
                <a className="address" href={mapUrl} target="_blank" rel="noreferrer">
                  <MapPin size={18} aria-hidden="true" />
                  <span>{clinic.address}</span>
                </a>
              )}
            </div>
            <div className="footer-booking">
              <h2>{clinic.footerBookingTitle || "Онлайн цаг захиалга"}</h2>
              <a className="button footer-book" href="#booking">
                {clinic.footerBookingLabel || "Одоо цаг авах"}
              </a>
              {(clinic.facebookUrl || clinic.instagramUrl) && (
                <div className="footer-social-links">
                  {clinic.facebookUrl && (
                    <a href={clinic.facebookUrl} target="_blank" rel="noreferrer">
                      Facebook ↗
                    </a>
                  )}
                  {clinic.instagramUrl && (
                    <a href={clinic.instagramUrl} target="_blank" rel="noreferrer">
                      Instagram ↗
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="copyright">
            {clinic.copyrightText || `© ${new Date().getFullYear()} ${name}. Бүх эрх хуулиар хамгаалагдсан.`}
          </div>
        </div>
      </footer>

      {/* Always-visible thumb-zone actions on phones. */}
      <div className="home-sticky-cta" role="group" aria-label="Шуурхай үйлдэл">
        <a href="#booking" className="button">
          📅 Цаг авах
        </a>
        <a href={tel} className="button button-outline">
          📞 Залгах
        </a>
      </div>
    </div>
  );
}
