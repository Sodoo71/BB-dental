"use client";

import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  MapPin,
  Stethoscope,
} from "lucide-react";
import { cloudinaryUrl } from "@/lib/cloudinary-url";
import { ClinicLogo } from "../clinic-branding";
import "./hero.css";

export const DEFAULT_HERO_TITLE = "Эрүүл инээмсэглэл.\nТанд зориулсан халамж.";
export const DEFAULT_HERO_SUBTITLE =
  "Шүдний эрүүл мэнддээ цаг гаргаарай. Эмч болон өөрт тохирох цагаа сонгон үзлэгийн захиалгаа хялбар бүртгүүлээрэй.";

const cards = [
  { label: "BB DENTAL CLINIC", title: "Таны инээмсэглэл, бидний халамж", href: "#booking", icon: null },
  { label: "ҮЙЛЧИЛГЭЭ", title: "Танд тохирох үйлчилгээ", href: "#services", icon: Stethoscope },
  { label: "МАНАЙ ЭМЧ НАР", title: "Эмчтэйгээ танилцаарай", href: "#doctors", icon: HeartHandshake },
  { label: "ОНЛАЙН ЦАГ ЗАХИАЛГА", title: "Өөрт тохирох цагаа сонгоорой", href: "#booking", icon: CalendarDays },
  { label: "ХОЛБОО БАРИХ", title: "Бид тантай ойрхон", href: "#contact", icon: MapPin },
] as const;

/**
 * Home hero: serif wordmark + headline on the left, a 3D card carousel on the
 * right (stacked below on phones; swipe or arrows). Headline, text and the
 * first card's image are edited by the admin (Тохиргоо › Нүүр хуудас).
 */
export default function Hero({
  clinicName = "BB Dental Clinic",
  title,
  subtitle,
  imageUrl,
}: {
  clinicName?: string;
  clinicPhone?: string;
  title?: string;
  subtitle?: string;
  imageUrl?: string;
}) {
  const [active, setActive] = useState(0);
  const touchX = useRef<number | null>(null);
  const move = (step: number) => setActive((current) => (current + step + cards.length) % cards.length);
  const headline = (title?.trim() || DEFAULT_HERO_TITLE).split("\n").filter(Boolean);
  const wordmark = clinicName.replace(/\s*clinic\s*$/i, "") || "BB Dental";

  const onTouchStart = (e: TouchEvent) => {
    touchX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (touchX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") move(-1);
    if (e.key === "ArrowRight") move(1);
  };

  return (
    <section id="home" className="v2-hero-hero" aria-label={`${clinicName} танилцуулга`}>
      <div className="v2-hero-layout">
        <div className="v2-hero-intro">
          <p className="v2-hero-eyebrow">
            <span aria-hidden="true" />
            {clinicName}
          </p>
          <p className="v2-hero-wordmark" aria-hidden="true">
            {wordmark}
            <span>CLINIC &amp; CARE</span>
          </p>
          <h1 className="v2-hero-headline">
            {headline.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </h1>
          <p className="v2-hero-description">{subtitle?.trim() || DEFAULT_HERO_SUBTITLE}</p>
          <div className="v2-hero-actions">
            <a href="#booking" className="v2-hero-primary">
              Үзлэгийн цаг авах
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
            <a href="#services" className="v2-hero-secondary">
              Үйлчилгээ үзэх
            </a>
          </div>
        </div>

        <section
          className="v2-hero-showcase"
          aria-label="Эмнэлгийн танилцуулга"
          aria-roledescription="карусель"
          onKeyDown={onKeyDown}
        >
          <div className="v2-hero-deck" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            {cards.map((card, index) => {
              const offset = ((index - active + cards.length + 2) % cards.length) - 2;
              const Icon = card.icon;
              return (
                <a
                  key={card.label + card.title}
                  href={card.href}
                  className={`v2-hero-card ${Icon ? "" : "v2-hero-logoCard"}`}
                  data-position={offset}
                  tabIndex={offset === 0 ? 0 : -1}
                  aria-hidden={offset !== 0}
                  aria-label={`${card.title} — дэлгэрэнгүй`}
                >
                  {Icon ? (
                    <div className="v2-hero-illustration">
                      <span className="v2-hero-iconRing">
                        <Icon size={72} strokeWidth={1} aria-hidden="true" />
                      </span>
                      <span className="v2-hero-cardBrand">{wordmark}</span>
                    </div>
                  ) : imageUrl ? (
                    // Cloudinary image chosen in the CMS.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cloudinaryUrl(imageUrl, { width: 600, height: 760 })}
                      alt={clinicName}
                      className="v2-hero-photo"
                      width={292}
                      height={380}
                      fetchPriority="high"
                    />
                  ) : (
                    <ClinicLogo alt={`${clinicName} лого`} width={480} height={480} preload className="v2-hero-logo" />
                  )}
                  <div className="v2-hero-caption">
                    <p>{card.label}</p>
                    <h2>{card.title}</h2>
                    <ArrowUpRight size={20} aria-hidden="true" />
                  </div>
                </a>
              );
            })}
          </div>
          <p className="v2-hero-hint" aria-hidden="true">
            ← ШИЛЖҮҮЛЭХ · ДАРЖ ДЭЛГЭРЭНГҮЙ →
          </p>
          <div className="v2-hero-controls">
            <button type="button" onClick={() => move(-1)} aria-label="Өмнөх карт">
              <ChevronLeft size={20} />
            </button>
            <span className="v2-hero-counter" aria-live="polite" aria-atomic="true">
              <span className="v2-hero-srOnly">{cards[active].title}, </span>
              {String(active + 1).padStart(2, "0")} / {String(cards.length).padStart(2, "0")}
            </span>
            <button type="button" onClick={() => move(1)} aria-label="Дараах карт">
              <ChevronRight size={20} />
            </button>
          </div>
        </section>
      </div>
    </section>
  );
}
