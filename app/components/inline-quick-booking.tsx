"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Calendar, Clock, Sparkles } from "lucide-react";
import { useResource } from "../erp/ui";
import { today } from "@/lib/domain";

/**
 * Home-page widget: the next open general-appointment times across all
 * doctors. Picking one opens /booking with the day and time preselected.
 */
export default function InlineQuickBooking() {
  const router = useRouter();
  const [from] = useState(today);
  const earliest = useResource<{
    items: { date: string; startTime: string; doctorName: string }[];
  }>(`/api/public/earliest?from=${from}`);
  const items = earliest.data?.items ?? [];
  const day = items[0]?.date;
  const times = [
    ...new Set(items.filter((i) => i.date === day).map((i) => i.startTime)),
  ].slice(0, 6);

  return (
    <section className="inline-quick-booking" aria-label="Шуурхай цаг хайгч">
      <div className="inline-booking-card">
        <div className="inline-booking-header">
          <div className="inline-booking-title">
            <span className="inline-badge">
              <Sparkles size={14} aria-hidden="true" /> Шуурхай цаг товлолт
            </span>
            <h3>Хамгийн ойрын сул цаг</h3>
            <p>Цагаа сонгоод нэр, утсаа үлдээхэд л болно.</p>
          </div>
          <Link href="/booking" className="inline-all-booking-link">
            Бүх цаг харах <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="quick-slots-preview">
          <div className="quick-slots-bar">
            <div className="slots-date-indicator">
              <Calendar size={16} aria-hidden="true" />
              <span>
                {day ? (
                  <>
                    Сул цагтай өдөр: <strong>{day}</strong>
                  </>
                ) : (
                  "Сул цаг шалгаж байна"
                )}
              </span>
            </div>
          </div>

          <div className="slots-pills-row">
            {earliest.loading ? (
              <div className="slots-loading" role="status">
                <Clock size={16} className="spin" aria-hidden="true" /> Сул цаг
                шалгаж байна…
              </div>
            ) : earliest.error ? (
              <div className="slots-none">
                <span>Цаг ачаалж чадсангүй.</span>
                <button
                  type="button"
                  className="button button-sm"
                  onClick={earliest.retry}
                >
                  Дахин оролдох
                </button>
              </div>
            ) : times.length > 0 ? (
              times.map((s) => (
                <button
                  type="button"
                  key={s}
                  className="quick-slot-pill"
                  onClick={() =>
                    router.push(
                      `/booking?${new URLSearchParams({ date: day!, time: s })}`,
                    )
                  }
                >
                  <Clock size={14} aria-hidden="true" />
                  <span>{s}</span>
                </button>
              ))
            ) : (
              <div className="slots-none">
                <span>Ойрын өдрүүдэд онлайн сул цаг алга.</span>
                <Link href="/booking" className="button button-sm">
                  Хуваарь харах
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
