"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Calendar, Clock, Sparkles } from "lucide-react";
import { api, useResource, type Entity } from "../erp/ui";
import { today } from "@/lib/domain";

export const PRIMARY_CONCERNS = [
  {
    id: "pain",
    title: "Шүд өвдөж байна",
    icon: "🦷",
    tag: "Яаралтай",
    subtitle: "Өвдөлт намдаах, анхан үзлэг",
    matchKeywords: ["өвдөлт", "анхан", "үзлэг", "яаралтай", "цоорол"],
  },
  {
    id: "consultation",
    title: "Үзлэг / Зөвлөгөө",
    icon: "🩺",
    tag: "Оношилгоо",
    subtitle: "Эмчийн зөвлөгөө, төлөвлөгөө",
    matchKeywords: ["үзлэг", "зөвлөгөө", "оношилгоо"],
  },
  {
    id: "cleaning",
    title: "Түүш цэвэрлэгээ",
    icon: "✨",
    tag: "Урьдчилан сэргийлэлт",
    subtitle: "Чулуу түүх, өнгөлгөө",
    matchKeywords: ["чулуу", "цэвэрлэгээ", "өнгөлөх", "түүш"],
  },
  {
    id: "filling",
    title: "Ломбо / Суваг",
    icon: "💎",
    tag: "Эмчилгээ",
    subtitle: "Цоорлын ломбо, сувгийн эмчилгээ",
    matchKeywords: ["ломбо", "суваг", "паалан"],
  },
  {
    id: "pediatric",
    title: "Хүүхдийн шүд",
    icon: "👶",
    tag: "0-12 нас",
    subtitle: "Хүүхдийн үзлэг, сүүн шүд",
    categoryMatch: "ХҮҮХЭД",
    matchKeywords: ["хүүхэд", "сүүн"],
  },
];

export function findMatchingService(
  services: Entity[],
  concernId: string,
): Entity | null {
  const concern = PRIMARY_CONCERNS.find((c) => c.id === concernId);
  if (!concern || !services.length) return services[0] || null;

  if (concern.categoryMatch) {
    const byCat = services.find(
      (s) =>
        s.category &&
        s.category.toUpperCase().includes(concern.categoryMatch.toUpperCase()),
    );
    if (byCat) return byCat;
  }

  for (const kw of concern.matchKeywords) {
    const match = services.find(
      (s) =>
        s.name?.toLowerCase().includes(kw) ||
        s.description?.toLowerCase().includes(kw),
    );
    if (match) return match;
  }
  return services[0] || null;
}

function getTomorrowDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export default function InlineQuickBooking() {
  const router = useRouter();
  const [selectedConcern, setSelectedConcern] = useState(PRIMARY_CONCERNS[0].id);
  const tomorrow = getTomorrowDate();
  const { data: catalog } = useResource<{
    services: Entity[];
    doctors: Entity[];
  }>("/api/public/catalog");

  const services = catalog?.services || [];
  const currentService = findMatchingService(services, selectedConcern);

  const slotKey = currentService ? `${currentService.id}|${tomorrow}` : "";
  const [loaded, setLoaded] = useState<{ key: string; slots: string[] }>({
    key: "",
    slots: [],
  });
  const slots = loaded.key === slotKey ? loaded.slots : [];
  const loadingSlots = Boolean(slotKey) && loaded.key !== slotKey;

  useEffect(() => {
    if (!currentService) return;
    const key = `${currentService.id}|${tomorrow}`;
    let aborted = false;
    api<{ suggestions: { doctor: Entity; slots: string[] }[] }>(
      `/api/public/suggestions?${new URLSearchParams({
        serviceId: currentService.id,
        date: tomorrow,
      })}`,
    )
      .then((res) => {
        if (aborted) return;
        const allSlots = Array.from(
          new Set(
            (res.suggestions || []).flatMap((s) => s.slots || []).slice(0, 6),
          ),
        ).sort();
        setLoaded({ key, slots: allSlots });
      })
      .catch(() => {
        if (!aborted) setLoaded({ key, slots: [] });
      });

    return () => {
      aborted = true;
    };
  }, [currentService, tomorrow]);

  const handleSlotClick = (slot: string) => {
    const params = new URLSearchParams({
      concern: selectedConcern,
      date: tomorrow,
      time: slot,
    });
    if (currentService?.id) params.set("service", currentService.id);
    router.push(`/booking?${params.toString()}`);
  };

  return (
    <section className="inline-quick-booking" aria-label="Шуурхай цаг хайгч">
      <div className="inline-booking-card">
        <div className="inline-booking-header">
          <div className="inline-booking-title">
            <span className="inline-badge">
              <Sparkles size={14} /> Шуурхай цаг товлолт
            </span>
            <h3>Танд ямар тусламж хэрэгтэй вэ?</h3>
            <p>Зовиураа сонгоод маргаашийн сул цагийг 30 секундэд захиалаарай.</p>
          </div>
          <Link href="/booking" className="inline-all-booking-link">
            Бүх хуваарь харах <ArrowRight size={15} />
          </Link>
        </div>

        {/* 5 Quick Concerns */}
        <div className="concern-selector-grid">
          {PRIMARY_CONCERNS.map((c) => {
            const active = selectedConcern === c.id;
            return (
              <button
                type="button"
                key={c.id}
                className={`concern-button ${active ? "is-active" : ""}`}
                onClick={() => setSelectedConcern(c.id)}
              >
                <span className="concern-icon">{c.icon}</span>
                <span className="concern-text">
                  <span className="concern-title">{c.title}</span>
                  <span className="concern-sub">{c.subtitle}</span>
                </span>
                {c.tag && <span className="concern-tag">{c.tag}</span>}
              </button>
            );
          })}
        </div>

        {/* Preview of Tomorrow's 30-min Slots */}
        <div className="quick-slots-preview">
          <div className="quick-slots-bar">
            <div className="slots-date-indicator">
              <Calendar size={16} />
              <span>
                Маргаашийн боломжит цагууд (<strong>{tomorrow}</strong>):
              </span>
            </div>
            <Link
              href={`/booking?concern=${selectedConcern}${currentService ? `&service=${currentService.id}` : ""}`}
              className="change-date-link"
            >
              Өөр өдөр сонгох →
            </Link>
          </div>

          <div className="slots-pills-row">
            {loadingSlots ? (
              <div className="slots-loading">
                <Clock size={16} className="spin" /> Сул цаг шалгаж байна…
              </div>
            ) : slots.length > 0 ? (
              slots.map((s) => (
                <button
                  type="button"
                  key={s}
                  className="quick-slot-pill"
                  onClick={() => handleSlotClick(s)}
                >
                  <Clock size={14} />
                  <span>{s}</span>
                </button>
              ))
            ) : (
              <div className="slots-none">
                <span>Маргаашийн онлайн цагууд дүүрсэн байна.</span>
                <Link
                  href={`/booking?concern=${selectedConcern}`}
                  className="button button-sm"
                >
                  Ойрын сул цаг олох
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
