"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, ExternalLink, MapPin, Menu, Phone, X } from "lucide-react";
import Hero from "./home/Hero";
import CategoryCards from "./home/category-cards";
import DoctorStrip from "./home/doctor-strip";
import { ClinicLogo } from "./clinic-branding";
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
      <ClinicLogo width={44} height={44} alt="" className="brand-logo" />
      <span>
        <span className="brand-name">{name}</span>
        <span className="brand-caption">CLINIC & CARE</span>
      </span>
    </a>
  );
}

/**
 * Public home (mobile-first): what the clinic does, who treats, how to book.
 * Every text and image comes from the admin CMS (Тохиргоо › Нүүр хуудас).
 */
export default function HomePage() {
  const { data, loading } = useResource<Catalog>("/api/public/catalog");
  const clinic = data?.clinic ?? {};
  const [menuOpen, setMenuOpen] = useState(false);
  const name = clinic.clinicName || "BB Dental Clinic";
  const phone = clinic.phone || "9596-3531";
  const tel = `tel:+976${phone.replace(/\D/g, "").replace(/^976/, "")}`;
  const whyUs = (clinic.whyUs || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const nav = [
    ["#services", "Үйлчилгээ"],
    ["#doctors", "Эмч нар"],
    ["/prices", "Үнийн жагсаалт"],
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
            {nav.map(([href, label]) =>
              href.startsWith("/") ? (
                <Link key={href} href={href} onClick={() => setMenuOpen(false)}>
                  {label}
                </Link>
              ) : (
                <a key={href} href={href} onClick={() => setMenuOpen(false)}>
                  {label}
                </a>
              ),
            )}
            <a href="/login" className="mobile-staff-link">
              Ажилтны нэвтрэх
            </a>
          </nav>
          <div className="header-actions">
            <a className="staff-access" href="/login">
              Ажилтны нэвтрэх
            </a>
            <a href={tel} className="phone-link header-phone-btn">
              <Phone size={15} aria-hidden="true" />
              <span>{phone}</span>
            </a>
            <Link href="/booking" className="button header-book">
              Цаг авах
            </Link>
          </div>
        </div>
      </header>

      <main>
        <Hero
          clinicName={name}
          clinicPhone={phone}
          title={clinic.heroTitle}
          subtitle={clinic.heroSubtitle}
          imageUrl={clinic.heroImageUrl}
        />

        <section className="home-section" id="services" aria-labelledby="services-heading">
          <div className="home-section-head">
            <h2 id="services-heading">Үйлчилгээ</h2>
            <Link href="/prices" className="home-section-link">
              Үнийн жагсаалт →
            </Link>
          </div>
          <CategoryCards categories={data?.categories ?? []} services={data?.services ?? []} loading={loading} />
        </section>

        <section className="home-section" id="doctors" aria-labelledby="doctors-heading">
          <div className="home-section-head">
            <h2 id="doctors-heading">Эмч нар</h2>
          </div>
          <DoctorStrip doctors={data?.doctors ?? []} loading={loading} />
        </section>

        {whyUs.length > 0 && (
          <section className="home-section" aria-labelledby="why-heading">
            <div className="home-section-head">
              <h2 id="why-heading">Яагаад бид</h2>
            </div>
            <ul className="home-why">
              {whyUs.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="home-section home-contact" id="contact" aria-labelledby="contact-heading">
          <div className="home-section-head">
            <h2 id="contact-heading">Холбоо барих</h2>
          </div>
          <ul className="home-contact-list">
            {clinic.address && (
              <li>
                <MapPin size={20} aria-hidden="true" />
                <span>{clinic.address}</span>
              </li>
            )}
            <li>
              <Phone size={20} aria-hidden="true" />
              <a href={tel}>+976 {phone}</a>
            </li>
            {clinic.hours && (
              <li>
                <Clock size={20} aria-hidden="true" />
                <span>{clinic.hours}</span>
              </li>
            )}
          </ul>
          <div className="home-contact-actions">
            <a
              href={`https://maps.google.com/?q=${encodeURIComponent(clinic.address || name)}`}
              target="_blank"
              rel="noreferrer"
              className="button button-outline"
            >
              Газрын зураг <ExternalLink size={16} aria-hidden="true" />
            </a>
            {clinic.facebookUrl && (
              <a href={clinic.facebookUrl} target="_blank" rel="noreferrer" className="button button-outline">
                Facebook
              </a>
            )}
            {clinic.instagramUrl && (
              <a href={clinic.instagramUrl} target="_blank" rel="noreferrer" className="button button-outline">
                Instagram
              </a>
            )}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-grid">
            <div className="footer-about">
              <Brand name={name} />
              {clinic.footerDescription && <p>{clinic.footerDescription}</p>}
            </div>
            <div className="footer-contact">
              <h2>{clinic.footerContactTitle || "Холбоо барих"}</h2>
              <a href={tel}>
                <Phone size={15} aria-hidden="true" /> +976 {phone}
              </a>
              {clinic.email && (
                <a className="email" href={`mailto:${clinic.email}`}>
                  {clinic.email}
                </a>
              )}
            </div>
            <div>
              <h2>{clinic.footerBookingTitle || "Онлайн цаг захиалга"}</h2>
              <Link className="button footer-book" href="/booking">
                {clinic.footerBookingLabel || "Цаг авах"}
              </Link>
            </div>
          </div>
          <div className="copyright">{clinic.copyrightText || `© ${new Date().getFullYear()} ${name}`}</div>
        </div>
      </footer>

      {/* Always-visible thumb-zone actions on phones. */}
      <div className="home-sticky-cta" role="group" aria-label="Шуурхай үйлдэл">
        <Link href="/booking" className="button">
          📅 Цаг авах
        </Link>
        <a href={tel} className="button button-outline">
          📞 Залгах
        </a>
      </div>
    </div>
  );
}
