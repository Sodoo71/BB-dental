"use client";

import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { ArrowDown, ArrowUp, Home } from "lucide-react";
import ImageUpload from "../../../components/image-upload";
import { parseFeaturedServiceIds } from "@/lib/featured-services";
import { api, Feedback, LoadingSkeleton, useResource, type Entity } from "../../ui";

const MAX_FEATURED = 12;

/** «Нүүр хуудас»: hero text/image and the featured («гол») services. */
export function HomepageCms({
  values,
  setValues,
  field,
}: {
  values: Record<string, string>;
  setValues: Dispatch<SetStateAction<Record<string, string>>>;
  field: (key: string, label: string, multiline?: boolean) => ReactNode;
}) {
  const services = useResource<{ items: (Entity & { id: string; active: boolean })[] }>(
    "/api/erp/services-admin",
  );
  const featured = parseFeaturedServiceIds(values.featuredServiceIds);
  const setFeatured = (ids: string[]) =>
    setValues((v) => ({ ...v, featuredServiceIds: JSON.stringify(ids) }));
  const active = (services.data?.items ?? []).filter((s) => s.active);
  const move = (index: number, delta: number) => {
    const next = [...featured];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setFeatured(next);
  };

  return (
    <>
      <section className="settings-section">
        <div className="settings-section-heading">
          <span>
            <Home size={22} aria-hidden="true" />
          </span>
          <div>
            <h2>Нүүр хэсэг (Hero)</h2>
            <p>Нүүр хуудасны дээд хэсгийн гарчиг, тайлбар, зураг.</p>
          </div>
        </div>
        <div className="settings-fields">
          {field("heroTitle", "Гарчиг")}
          {field("heroSubtitle", "Тайлбар", true)}
        </div>
        <ImageUpload
          value={values.heroImageUrl || ""}
          purpose="hero"
          label="Нүүр зураг сонгох"
          onChange={(value) => setValues((v) => ({ ...v, heroImageUrl: value }))}
        />
        <small>Зураг хоосон бол эмнэлгийн лого харагдана.</small>
      </section>
      <section className="settings-section" aria-labelledby="featured-title">
        <h2 id="featured-title">Гол үйлчилгээ</h2>
        <p>
          Нүүр хуудсанд харагдах үйлчилгээ ({featured.length}/{MAX_FEATURED}).
          Сонгоогүй бол эхний 6 идэвхтэй үйлчилгээ харагдана.
        </p>
        {services.error && <Feedback retry={services.retry}>{services.error}</Feedback>}
        {services.loading && <LoadingSkeleton />}
        {featured.length > 0 && (
          <ol className="featured-order">
            {featured.map((id, index) => {
              const service = active.find((s) => s.id === id);
              return (
                <li key={id}>
                  <span>{service?.name || "Нуусан эсвэл устсан үйлчилгээ"}</span>
                  <span className="order-buttons">
                    <button
                      type="button"
                      aria-label={`${service?.name} дээш`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`${service?.name} доош`}
                      disabled={index === featured.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => setFeatured(featured.filter((x) => x !== id))}
                    >
                      Хасах
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <div className="featured-picker">
          {active
            .filter((s) => !featured.includes(s.id))
            .map((s) => (
              <button
                type="button"
                key={s.id}
                className="service-chip"
                disabled={featured.length >= MAX_FEATURED}
                onClick={() => setFeatured([...featured, s.id])}
              >
                + {s.name}
              </button>
            ))}
        </div>
      </section>
    </>
  );
}

/** Public display order of doctors; saved immediately. */
export function DoctorOrder({ onMessage }: { onMessage: (m: string) => void }) {
  const [version, setVersion] = useState(0);
  const request = useResource<{ items: (Entity & { id: string })[] }>(
    "/api/erp/doctors",
    version,
  );
  const [order, setOrder] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const doctors = (request.data?.items ?? []).filter((d) => d.active);
  const ids = order ?? doctors.map((d) => d.id);
  const move = (index: number, delta: number) => {
    const next = [...ids];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setOrder(next);
  };
  return (
    <section className="settings-section" aria-labelledby="doctor-order-title">
      <h2 id="doctor-order-title">Эмч нарын харагдах дараалал</h2>
      <p>Нүүр хуудас болон цаг захиалгад энэ дарааллаар харагдана.</p>
      {request.error && <Feedback retry={request.retry}>{request.error}</Feedback>}
      {request.loading && <LoadingSkeleton />}
      {error && <Feedback>{error}</Feedback>}
      <ol className="featured-order">
        {ids.map((id, index) => {
          const doctor = doctors.find((d) => d.id === id);
          return (
            <li key={id}>
              <span>
                {doctor?.name}
                <small> · {doctor?.specialty}</small>
              </span>
              <span className="order-buttons">
                <button type="button" aria-label={`${doctor?.name} дээш`} disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`${doctor?.name} доош`}
                  disabled={index === ids.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={16} />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="erp-primary"
        disabled={busy || !order}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await api("/api/erp/doctors-order", "POST", { ids });
            setOrder(null);
            setVersion((v) => v + 1);
            onMessage("Эмч нарын дараалал хадгалагдлаа.");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        Дараалал хадгалах
      </button>
    </section>
  );
}
