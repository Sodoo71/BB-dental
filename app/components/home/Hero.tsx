"use client";

import { cloudinaryUrl } from "@/lib/cloudinary-url";
import Link from "next/link";
import { ArrowUpRight, Phone, CheckCircle2 } from "lucide-react";
import { ClinicLogo } from "../clinic-branding";
import "./hero.css";

export const DEFAULT_HERO_TITLE = "Өвдөлтгүй, тухтай шүдний тусламж үйлчилгээ";
export const DEFAULT_HERO_SUBTITLE =
  "Орчин үеийн дэвшилтэт тоног төхөөрөмж, 10+ жилийн туршлагатай мэргэжлийн эмч нарын баг таны гэр бүлд эрүүл, өөртөө итгэлтэй инээмсэглэлийг бэлэглэнэ.";

/** Home hero. Title, text and image are edited by the admin (Нүүр хуудас). */
export default function Hero({
  clinicName = "BB Dental Clinic",
  clinicPhone = "9596-3531",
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
  const tel = `tel:+976${clinicPhone.replace(/\D/g, "").replace(/^976/, "")}`;

  return (
    <section
      id="home"
      className="bloom-hero"
      aria-label="BB Dental Clinic танилцуулга"
    >
      <div className="bloom-wordmark" aria-hidden="true">
        BB DENTAL<span>CLINIC & CARE</span>
      </div>

      <div className="bloom-hero-feature">
        <div className="bloom-hero-copy">
          <p className="eyebrow">{clinicName} · Шүдний эмнэлэг</p>
          <h1 className="bloom-hero-title">{title || DEFAULT_HERO_TITLE}</h1>
          <p>{subtitle || DEFAULT_HERO_SUBTITLE}</p>

          <div className="bloom-hero-actions">
            <Link href="/booking" className="bloom-book hero-btn-primary">
              🟢 Одоо цаг захиалах <ArrowUpRight size={18} />
            </Link>
            <a href={tel} className="hero-btn-call">
              <Phone size={18} /> 📞 Утсаар зөвлөгөө авах
            </a>
          </div>

          <div className="hero-trust-badges">
            <span className="trust-badge-item">
              <CheckCircle2 size={16} /> 100% Ариутгал
            </span>
            <span className="trust-badge-item">
              <CheckCircle2 size={16} /> Туршлагатай эмч нар
            </span>
            <span className="trust-badge-item">
              <CheckCircle2 size={16} /> Хүүхдэд ээлтэй
            </span>
          </div>
        </div>

        <div className="bloom-hero-emblem">
          {imageUrl ? (
            // Cloudinary image chosen in admin settings.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cloudinaryUrl(imageUrl, { width: 1120, height: 840 })}
              alt={clinicName}
              className="hero-image"
              width={560}
              height={420}
              fetchPriority="high"
            />
          ) : (
            <ClinicLogo
              width={320}
              height={320}
              alt={`${clinicName} лого`}
              className="hero-logo"
              preload
            />
          )}
        </div>
      </div>
    </section>
  );
}
