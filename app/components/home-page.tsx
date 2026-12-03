"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Phone, MapPin, Clock, ExternalLink, Calendar, Menu, X } from "lucide-react";
import Hero from "./home/Hero";
import InlineQuickBooking from "./inline-quick-booking";
import HomeCatalog from "./home-catalog";
import { ClinicLogo } from "./clinic-branding";
import { api } from "../erp/ui";

function Brand({ name = "BB Dental Clinic" }: { name?: string }) {
  return (
    <a href="#home" className="brand" aria-label="BB Dental Clinic нүүр хуудас">
      <ClinicLogo
        width={50}
        height={50}
        alt="BB Dental лого"
        className="brand-logo"
      />
      <span>
        <span className="brand-name">{name}</span>
        <span className="brand-caption">CLINIC & CARE</span>
      </span>
    </a>
  );
}

export default function HomePage() {
  const [clinic, setClinic] = useState<Record<string, string>>({});
  const contactPhone = clinic.phone ?? "9596-3531";
  const contactEmail = clinic.email ?? "sodoosodbileg71@gmail.com";
  const tel = `tel:+976${contactPhone.replace(/\D/g, "").replace(/^976/, "")}`;
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let request: AbortController | undefined;
    async function refreshClinic() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const { clinic } = await api<{ clinic: Record<string, string> }>(
          "/api/public/clinic",
          "GET",
          undefined,
          controller.signal,
        );
        if (clinic && !controller.signal.aborted) setClinic(clinic);
      } catch {
        // Keep the currently displayed settings during connection failure
      }
    }
    void refreshClinic();
    window.addEventListener("focus", refreshClinic);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refreshClinic);
    };
  }, []);

  return (
    <div className="public-home">
      {/* 1. Header: Logo + Working Hours + Call Button + Book Button */}
      <header className="site-header">
        <div className="header-inner">
          <Brand name={clinic.clinicName} />

          <div className="header-working-hours">
            <Clock size={14} className="header-clock-icon" />
            <span>Да-Ба 09:00-19:00 | Бя-Ня 10:00-18:00</span>
          </div>

          <button
            className="menu-toggle"
            aria-label={menuOpen ? "Цэс хаах" : "Цэс нээх"}
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <nav
            id="main-nav"
            className={`main-nav ${menuOpen ? "is-open" : ""}`}
            aria-label="Үндсэн цэс"
          >
            <a href="#services" onClick={() => setMenuOpen(false)}>
              Үйлчилгээ
            </a>
            <a href="#doctors" onClick={() => setMenuOpen(false)}>
              Эмч нар
            </a>
            <Link href="/booking" onClick={() => setMenuOpen(false)}>
              Цаг захиалга
            </Link>
            <a href="#contact" onClick={() => setMenuOpen(false)}>
              Хаяг & Байршил
            </a>
            <a href="/login" className="mobile-staff-link">
              Ажилтны нэвтрэх
            </a>
          </nav>

          <div className="header-actions">
            <a className="staff-access" href="/login">
              Ажилтны нэвтрэх
            </a>
            <a href={tel} className="phone-link header-phone-btn">
              <Phone size={15} />
              <span>9596-3531 Залгах</span>
            </a>
            <Link href="/booking" className="button header-book">
              <Calendar size={15} />
              <span>Цаг авах</span>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* 2. Hero: Headline + Actions + Trust Badges */}
        <Hero
          clinicName={clinic.clinicName}
          clinicPhone={contactPhone}
          title={clinic.heroTitle}
          subtitle={clinic.heroSubtitle}
          imageUrl={clinic.heroImageUrl}
        />

        {/* 3. Inline Quick Booking */}
        <InlineQuickBooking />

        {/* 4. Core Services (6 directions) + 79 Tariff + Doctors */}
        <HomeCatalog />

        {/* 5. Address & Working Hours & Google Map */}
        <section className="public-location-section" id="contact">
          <div className="location-container">
            <div className="section-heading">
              <p className="eyebrow">ХАЯГ & БАЙРШИЛ</p>
              <h2>Бидэнтэй холбогдох, хүрэлцэн ирэх</h2>
              <p>Төв зам дагуу, автобусны буудлын дэргэд, зогсоол сайтай тухтай орчин.</p>
            </div>

            <div className="location-grid">
              <div className="location-info-card">
                <div className="location-item">
                  <div className="location-icon">
                    <MapPin size={22} />
                  </div>
                  <div>
                    <h4>Хаяг, байршил</h4>
                    <p>
                      {clinic.address ||
                        "БГД, 12-р хороо, 3, 4-р хороолол, Бичлийн автобусны буудал дээр, Азифармтай эмийн сангийн 3 давхарт, BB Dental Clinic"}
                    </p>
                  </div>
                </div>

                <div className="location-item">
                  <div className="location-icon">
                    <Clock size={22} />
                  </div>
                  <div>
                    <h4>Цагийн хуваарь</h4>
                    <p>
                      <strong>Даваа - Баасан:</strong> 09:00 - 19:00<br />
                      <strong>Бямба - Ням:</strong> 10:00 - 18:00
                    </p>
                  </div>
                </div>

                <div className="location-item">
                  <div className="location-icon">
                    <Phone size={22} />
                  </div>
                  <div>
                    <h4>Шуурхай холбоо барих</h4>
                    <p>
                      Утас:{" "}
                      <a href={tel} className="location-tel">
                        +976 {contactPhone}
                      </a>
                      <br />
                      И-мэйл: {contactEmail}
                    </p>
                  </div>
                </div>

                <div className="location-actions">
                  <a
                    href="https://maps.google.com/?q=BB+Dental+Clinic+Ulaanbaatar"
                    target="_blank"
                    rel="noreferrer"
                    className="button button-outline map-external-link"
                  >
                    <span>Google Map нээх</span>
                    <ExternalLink size={16} />
                  </a>
                  <Link href="/booking" className="button">
                    Цаг захиалах →
                  </Link>
                </div>
              </div>

              {/* Interactive Google Map iframe container */}
              <div className="location-map-wrapper">
                <iframe
                  title="BB Dental Clinic Google Map"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2673.8475225407856!2d106.87023!3d47.91524!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x5d9692484fa5b3c3%3A0x9d5b7a5a8f4c2e6!2sUlaanbaatar!5e0!3m2!1sen!2smn!4v1700000000000!5m2!1sen!2smn"
                  width="100%"
                  height="100%"
                  style={{ border: 0, minHeight: 320, borderRadius: 16 }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-grid">
            <div className="footer-about">
              <Brand name={clinic.clinicName} />
              <p>
                {clinic.footerDescription ??
                  "Танд болон таны гэр бүлд чанартай, сэтгэл ханамжтай шүдний тусламж үйлчилгээг үзүүлэхэд бид бэлэн байна."}
              </p>
            </div>
            <div>
              <h2>{clinic.footerHoursTitle ?? "Цагийн хуваарь"}</h2>
              <p>
                {clinic.hours ??
                  "Даваа - Баасан: 09:00 - 19:00 | Бямба - Ням: 10:00 - 18:00"}
              </p>
            </div>
            <div className="footer-contact">
              <h2>{clinic.footerContactTitle ?? "Холбоо барих"}</h2>
              <a href={tel}>
                <Phone size={15} /> +976 {contactPhone}
              </a>
              {contactEmail && (
                <a className="email" href={`mailto:${contactEmail}`}>
                  {contactEmail}
                </a>
              )}
            </div>
            <div>
              <h2>{clinic.footerBookingTitle ?? "Онлайн цаг захиалга"}</h2>
              <Link className="button footer-book" href="/booking">
                {clinic.footerBookingLabel ?? "Одоо цаг авах"}
              </Link>
            </div>
          </div>

          <div className="copyright">
            {clinic.copyrightText ??
              "© 2026 BB Dental Clinic. Бүх эрх хуулиар хамгаалагдсан."}
          </div>
        </div>
      </footer>
    </div>
  );
}
