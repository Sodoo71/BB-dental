import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Phone } from "lucide-react";
import PublicClinic from "../components/public-clinic";
import { ClinicLogo } from "../components/clinic-branding";

export const metadata: Metadata = {
  title: "30-Секундын хурдан цаг захиалга | BB Dental Clinic",
  description:
    "Зовиур, өдөр болон 30 минутын тохирох цагаа сонгон нэр, утсаараа шуурхай цаг захиалаарай.",
};

export default function BookingPage() {
  return (
    <div className="public-home booking-page">
      <header className="booking-page-header">
        <Link href="/" className="booking-page-brand">
          <ClinicLogo width={40} height={40} alt="BB Dental Clinic" />
          <span>
            <strong>BB Dental Clinic</strong>
            <small>Онлайн цаг товлолт</small>
          </span>
        </Link>
        <div className="booking-header-actions">
          <a href="tel:+97695963531" className="booking-call-badge">
            <Phone size={15} />
            <span>9596-3531 Залгах</span>
          </a>
          <Link href="/" className="booking-back-home">
            <ArrowLeft size={16} /> <span>Нүүр хуудас</span>
          </Link>
        </div>
      </header>

      <main>
        <Suspense
          fallback={
            <div className="erp-loading">Цаг захиалгын систем ачаалж байна…</div>
          }
        >
          <PublicClinic />
        </Suspense>
      </main>

      <footer className="booking-page-footer">
        <p>BB Dental Clinic · 3, 4-р хороолол, Бичлийн автобусны буудал дээр · Утас: 9596-3531</p>
      </footer>
    </div>
  );
}
