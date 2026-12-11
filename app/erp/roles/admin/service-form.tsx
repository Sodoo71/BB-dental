"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, PackageOpen, Plus, Trash2 } from "lucide-react";
import ImageUpload from "@/app/components/image-upload";
import { validDuration } from "@/lib/tariff-import";
import { bomProblems, type BomLine } from "@/lib/bom-plan";
import { displayCategoryName } from "@/lib/service-categories";
import { api, useModalGuard, useResource, type Entity } from "../../ui";

type InventoryOption = { id: string; name: string; unit: string; quantity: number; sku: string };
type MaterialRow = { itemId: string; quantity: number; name?: string; unit?: string; stock?: number };
type BomData = { items: InventoryOption[]; materials: MaterialRow[] };

const QUICK_MINUTES = [15, 30, 45, 60, 90];

/**
 * Service add/edit in clear sections: basics, doctors, materials (BOM) and
 * public display. Saves the service, then its BOM (which inventory items one
 * treatment of this service consumes).
 */
export default function ServiceForm({
  item,
  doctors,
  categories,
  onCancel,
  onSaved,
}: {
  item?: Entity;
  doctors: Entity[];
  categories: string[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [savedId, setSavedId] = useState<string | undefined>(item?.id ? String(item.id) : undefined);
  const [name, setName] = useState(String(item?.name ?? ""));
  const [category, setCategory] = useState(String(item?.category ?? ""));
  const [price, setPrice] = useState(String(item?.price ?? ""));
  const [duration, setDuration] = useState(String(item?.duration ?? 30));
  const [doctorIds, setDoctorIds] = useState<string[]>(Array.isArray(item?.doctorIds) ? (item!.doctorIds as string[]) : []);
  const [description, setDescription] = useState(String(item?.description ?? ""));
  const [imageUrl, setImageUrl] = useState(String(item?.imageUrl ?? ""));
  const [sortOrder, setSortOrder] = useState(String((item as Record<string, unknown> | undefined)?.sortOrder ?? 0));
  const [active, setActive] = useState(item?.active !== false);
  const [showMore, setShowMore] = useState(Boolean(item?.description || item?.imageUrl));
  const [materials, setMaterials] = useState<MaterialRow[] | null>(null);
  const [bomDirty, setBomDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useModalGuard(busy || uploading);

  const bom = useResource<BomData>(`/api/erp/service-materials${savedId ? `?serviceId=${savedId}` : ""}`);
  const inventory = bom.data?.items ?? [];
  const rows: MaterialRow[] = materials ?? bom.data?.materials ?? [];
  const byId = new Map(inventory.map((i) => [i.id, i]));
  const editRows = (next: MaterialRow[]) => {
    setMaterials(next);
    setBomDirty(true);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const priceValue = Number(price);
    const minutes = Number(duration);
    if (name.trim().length < 2) return setError("Үйлчилгээний нэрээ оруулна уу.");
    if (!category.trim()) return setError("Ангиллаа оруулна уу.");
    if (!Number.isInteger(priceValue) || priceValue < 0) return setError("Үнийг 0 ба түүнээс их бүхэл тоогоор оруулна уу.");
    if (!validDuration(minutes)) return setError("Хугацаа 5–480 минут, 5-д хуваагддаг байна.");
    const lines: BomLine[] = rows.filter((r) => r.itemId).map((r) => ({ itemId: r.itemId, quantity: Number(r.quantity) }));
    const problem = bomProblems(lines)[0];
    if (problem) return setError(problem);

    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        category: category.trim(),
        price: priceValue,
        duration: minutes,
        doctorIds,
        description,
        imageUrl,
        sortOrder: Number(sortOrder) || 0,
        active,
      };
      let id = savedId;
      if (id) await api(`/api/erp/services/${id}`, "PATCH", payload);
      else {
        id = String((await api<{ id: string }>("/api/erp/services", "POST", payload)).id);
        setSavedId(id);
      }
      if (bomDirty && !bom.error) {
        try {
          await api("/api/erp/service-materials", "POST", { serviceId: id, materials: lines });
        } catch (err) {
          setError(`Үйлчилгээ хадгалагдлаа, харин материал хадгалагдсангүй: ${(err as Error).message}`);
          return;
        }
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message || "Хадгалахад алдаа гарлаа.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sf-form" onSubmit={submit} noValidate>
      <section className="sf-section" aria-labelledby="sf-basic">
        <h3 id="sf-basic">Үндсэн мэдээлэл</h3>
        <label className="sf-field sf-wide">
          <span>Үйлчилгээний нэр *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="Жишээ: Сувгийн эмчилгээ — Их араа" required />
        </label>
        <label className="sf-field sf-wide">
          <span>Ангилал *</span>
          <input list="sf-categories" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={100} placeholder="Сонгох эсвэл шинээр бичих" required />
          <datalist id="sf-categories">
            {categories.map((c) => (
              <option key={c} value={c}>
                {displayCategoryName(c)}
              </option>
            ))}
          </datalist>
        </label>
        <label className="sf-field">
          <span>Үнэ (₮) *</span>
          <input type="number" inputMode="numeric" min={0} step={1000} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" required />
        </label>
        <div className="sf-field">
          <label htmlFor="sf-duration">Хугацаа (минут) *</label>
          <input id="sf-duration" type="number" inputMode="numeric" min={5} max={480} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} required />
          <div className="sf-chips" role="group" aria-label="Түгээмэл хугацаа">
            {QUICK_MINUTES.map((m) => (
              <button key={m} type="button" className={Number(duration) === m ? "is-on" : ""} aria-pressed={Number(duration) === m} onClick={() => setDuration(String(m))}>
                {m}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="sf-section" aria-labelledby="sf-doctors">
        <h3 id="sf-doctors">Эмч</h3>
        <p className="sf-hint">Энэ үйлчилгээг хийх эмч нар. Сонгохгүй бол бүх эмч хийнэ.</p>
        <div className="sf-chips sf-chips-wrap" role="group" aria-label="Эмч">
          {doctors.map((d) => {
            const on = doctorIds.includes(String(d.id));
            return (
              <button
                key={d.id}
                type="button"
                className={on ? "is-on" : ""}
                aria-pressed={on}
                onClick={() => setDoctorIds((ids) => (on ? ids.filter((x) => x !== d.id) : [...ids, String(d.id)]))}
              >
                {String(d.name)}
              </button>
            );
          })}
          {doctors.length === 0 && <span className="sf-hint">Идэвхтэй эмч алга.</span>}
        </div>
      </section>

      <section className="sf-section" aria-labelledby="sf-bom">
        <h3 id="sf-bom">
          <PackageOpen size={16} aria-hidden="true" /> Материал (BOM)
        </h3>
        <p className="sf-hint">Энэ үйлчилгээг нэг удаа хийхэд агуулахаас хасагдах бараа. Эмчилгээ бүртгэхэд автоматаар хасагдана.</p>
        {bom.error ? (
          <p className="sf-warn" role="status">
            Материалын мэдээлэл ачаалагдсангүй. DB-д сүүлийн migration ороогүй байж магадгүй (<code>npm run db:migrate</code>).
          </p>
        ) : bom.loading && !bom.data ? (
          <p className="sf-hint">Ачаалж байна…</p>
        ) : inventory.length === 0 ? (
          <p className="sf-warn">
            Бараа материал бүртгэгдээгүй байна. <Link href="/erp/inventory">Бараа материал</Link> хэсэгт эхлээд нэмнэ үү.
          </p>
        ) : (
          <>
            {rows.length === 0 && <p className="sf-empty">Материал тохируулаагүй. Эмчилгээ бүртгэхэд агуулахаас юу ч хасагдахгүй.</p>}
            <ul className="sf-bom">
              {rows.map((row, index) => {
                const stockItem = byId.get(row.itemId);
                const taken = new Set(rows.filter((_, i) => i !== index).map((r) => r.itemId));
                return (
                  <li key={index}>
                    <select
                      aria-label="Бараа материал"
                      value={row.itemId}
                      onChange={(e) => editRows(rows.map((r, i) => (i === index ? { ...r, itemId: e.target.value } : r)))}
                    >
                      <option value="">Бараа сонгох…</option>
                      {inventory.map((inv) => (
                        <option key={inv.id} value={inv.id} disabled={taken.has(inv.id)}>
                          {inv.name} · үлдэгдэл {inv.quantity} {inv.unit}
                        </option>
                      ))}
                    </select>
                    <span className="sf-qty">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={1000}
                        aria-label="Тоо ширхэг"
                        value={row.quantity}
                        onChange={(e) => editRows(rows.map((r, i) => (i === index ? { ...r, quantity: Number(e.target.value) } : r)))}
                      />
                      <small>{stockItem?.unit ?? "ш"}</small>
                    </span>
                    <button type="button" className="sf-remove" aria-label="Материал хасах" onClick={() => editRows(rows.filter((_, i) => i !== index))}>
                      <Trash2 size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <button type="button" className="sf-add" onClick={() => editRows([...rows, { itemId: "", quantity: 1 }])} disabled={rows.length >= inventory.length}>
              <Plus size={16} aria-hidden="true" /> Материал нэмэх
            </button>
          </>
        )}
      </section>

      <section className="sf-section" aria-labelledby="sf-public">
        <div className="sf-row-between">
          <h3 id="sf-public">Нүүр хуудсанд харагдах</h3>
          <button type="button" role="switch" aria-checked={active} aria-labelledby="sf-public" className="sf-switch" onClick={() => setActive((v) => !v)}>
            <span />
          </button>
        </div>
        <button type="button" className="sf-more" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
          Тайлбар, зураг, эрэмбэ <ChevronDown size={16} aria-hidden="true" />
        </button>
        {showMore && (
          <div className="sf-more-body">
            <label className="sf-field sf-wide">
              <span>Тайлбар</span>
              <textarea rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <div className="sf-field sf-wide">
              <span>Зураг</span>
              <ImageUpload value={imageUrl} onChange={setImageUrl} purpose="services" onBusyChange={setUploading} label="Үйлчилгээний зураг" />
            </div>
            <label className="sf-field">
              <span>Харагдах эрэмбэ</span>
              <input type="number" inputMode="numeric" min={0} max={100000} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
              <small>Бага тоотой нь эхэнд.</small>
            </label>
          </div>
        )}
      </section>

      {error && (
        <p className="sf-error" role="alert">
          {error}
        </p>
      )}
      <div className="sf-footer">
        <button type="button" className="erp-secondary" onClick={onCancel} disabled={busy}>
          Цуцлах
        </button>
        <button type="submit" className="erp-primary" disabled={busy || uploading}>
          {busy ? "Хадгалж байна…" : item ? "Хадгалах" : "Үйлчилгээ нэмэх"}
        </button>
      </div>
    </form>
  );
}
