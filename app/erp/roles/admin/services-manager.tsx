"use client";

import { useRef, useState } from "react";
import { Download, Pencil, Plus, Search, Upload, X } from "lucide-react";
import { validDuration } from "@/lib/tariff-import";
import { displayCategoryName } from "@/lib/service-categories";
import { api, Empty, Feedback, LoadingSkeleton, Money, useResource, type Entity } from "../../ui";

type Service = Entity & {
  id: string;
  name: string;
  category: string;
  price: number;
  duration: number;
  durationConfigured: boolean;
  active: boolean;
  materialCount?: number;
};
type Filter = "all" | "active" | "hidden" | "unset";

const durationError = "5–480 минут, 5-д хуваагддаг тоо оруулна уу.";
const withoutKey = (record: Record<string, string>, key: string) => {
  const next = { ...record };
  delete next[key];
  return next;
};

/**
 * Admin service manager, one calm screen: status tabs with counts, a single
 * toolbar (search · category · Excel · add), the list grouped by category with
 * inline duration and an on/off switch, and a bulk bar only while rows are
 * selected. Services are hidden, never deleted.
 */
export default function ServicesManager({
  version,
  onEdit,
  onCreate,
}: {
  version: number;
  onEdit: (item: Entity) => void;
  onCreate: () => void;
}) {
  const [refresh, setRefresh] = useState(0);
  const request = useResource<{ items: Service[]; unconfigured: number }>("/api/erp/services-admin", version + refresh);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDuration, setBulkDuration] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  if (request.error) return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;

  const all = request.data.items;
  const counts: Record<Filter, number> = {
    all: all.length,
    active: all.filter((s) => s.active).length,
    hidden: all.filter((s) => !s.active).length,
    unset: all.filter((s) => !s.durationConfigured).length,
  };
  const categories = [...new Set(all.map((s) => s.category))];
  const q = search.trim().toLocaleLowerCase();
  const items = all.filter(
    (s) =>
      (!category || s.category === category) &&
      (!q || `${s.name} ${s.category}`.toLocaleLowerCase().includes(q)) &&
      (filter === "all" ||
        (filter === "unset" && !s.durationConfigured) ||
        (filter === "active" && s.active) ||
        (filter === "hidden" && !s.active)),
  );
  const groups = categories
    .map((c) => ({ name: c, rows: items.filter((s) => s.category === c) }))
    .filter((g) => g.rows.length > 0);
  const allVisibleSelected = items.length > 0 && items.every((s) => selected.has(s.id));

  async function save(changes: { id: string; duration?: number; active?: boolean }[], done: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/erp/services-bulk", "POST", { items: changes });
      setMessage(done);
      setRefresh((n) => n + 1);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveInline(service: Service) {
    const raw = drafts[service.id];
    if (raw === undefined) return;
    const value = Number(raw);
    if (!validDuration(value)) return setError(`${service.name}: ${durationError}`);
    if (value === service.duration && service.durationConfigured) {
      setDrafts((d) => withoutKey(d, service.id));
      return;
    }
    if (await save([{ id: service.id, duration: value }], `${service.name}: ${value} минут хадгалагдлаа.`))
      setDrafts((d) => withoutKey(d, service.id));
  }

  async function applyBulk() {
    const value = Number(bulkDuration);
    if (!validDuration(value)) return setError(durationError);
    const ids = [...selected];
    if (await save(ids.map((id) => ({ id, duration: value })), `${ids.length} үйлчилгээнд ${value} минут оноолоо.`)) {
      setSelected(new Set());
      setBulkDuration("");
    }
  }

  async function importTariff(file: File) {
    setBusy(true);
    setError("");
    setMessage("");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/erp/tariff/import", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || json.message || "Тариф оруулахад алдаа гарлаа.");
      setMessage(json.message || "Тариф амжилттай шинэчлэгдлээ.");
      setRefresh((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const toggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const tabs: [Filter, string][] = [
    ["all", "Бүгд"],
    ["active", "Идэвхтэй"],
    ["hidden", "Нуусан"],
    ["unset", "Хугацаа тохируулаагүй"],
  ];

  return (
    <div className="erp-panel sm-panel">
      <div className="sm-tabs" role="tablist" aria-label="Үйлчилгээний төлөв">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`sm-tab${filter === key ? " is-active" : ""}${key === "unset" && counts.unset > 0 ? " is-warn" : ""}`}
            onClick={() => setFilter(key)}
          >
            {label} <span className="sm-count">{counts[key]}</span>
          </button>
        ))}
      </div>

      <div className="sm-toolbar">
        <label className="sm-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Үйлчилгээ хайх"
            placeholder="Үйлчилгээ хайх…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select aria-label="Ангилал" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Бүх ангилал</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {displayCategoryName(c)}
            </option>
          ))}
        </select>
        <div className="sm-actions">
          <a href="/api/export/tariff" className="erp-secondary sm-icon-btn" download title="Тарифыг Excel файлаар татах">
            <Download size={16} aria-hidden="true" /> <span>Excel татах</span>
          </a>
          <button
            type="button"
            className="erp-secondary sm-icon-btn"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
            title="Excel (.xlsx) файлаас тариф шинэчлэх"
          >
            <Upload size={16} aria-hidden="true" /> <span>Excel оруулах</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importTariff(file);
            }}
          />
          <button type="button" className="erp-primary" onClick={onCreate}>
            <Plus size={16} aria-hidden="true" /> Нэмэх
          </button>
        </div>
      </div>

      {error && <Feedback>{error}</Feedback>}
      {message && (
        <p className="sm-message" role="status">
          {message}
        </p>
      )}

      {items.length === 0 ? (
        <Empty />
      ) : (
        <div className="sm-list">
          <div className="sm-head" aria-hidden="true">
            <span />
            <span>Үйлчилгээ</span>
            <span>Үнэ</span>
            <span>Хугацаа</span>
            <span>Харагдах</span>
            <span />
          </div>
          <label className="sm-select-all">
            <input type="checkbox" checked={allVisibleSelected} onChange={() => toggle(items.map((s) => s.id), !allVisibleSelected)} />
            Харагдаж буй {items.length}-г сонгох
          </label>
          {groups.map((g) => {
            const ids = g.rows.map((s) => s.id);
            const groupSelected = ids.every((id) => selected.has(id));
            return (
              <section key={g.name} className="sm-group" aria-label={displayCategoryName(g.name)}>
                <header className="sm-group-head">
                  <input
                    type="checkbox"
                    aria-label={`${displayCategoryName(g.name)} ангиллыг бүгдийг сонгох`}
                    checked={groupSelected}
                    onChange={() => toggle(ids, !groupSelected)}
                  />
                  <h3>{displayCategoryName(g.name)}</h3>
                  <span>{g.rows.length}</span>
                </header>
                <ul>
                  {g.rows.map((s) => {
                    const draft = drafts[s.id];
                    const invalid = draft !== undefined && !validDuration(Number(draft));
                    return (
                      <li key={s.id} className={`sm-row${s.active ? "" : " is-muted"}${selected.has(s.id) ? " is-selected" : ""}`}>
                        <input
                          type="checkbox"
                          aria-label={`${s.name} сонгох`}
                          checked={selected.has(s.id)}
                          onChange={() => toggle([s.id], !selected.has(s.id))}
                        />
                        <span className="sm-name">
                          {s.name}
                          {s.materialCount ? (
                            <span className="sm-bom" title="Тохируулсан материал (BOM)">
                              BOM {s.materialCount}
                            </span>
                          ) : null}
                        </span>
                        <span className="sm-price">
                          <Money value={s.price} />
                        </span>
                        <span className={`sm-duration${!s.durationConfigured ? " is-unset" : ""}`}>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={5}
                            max={480}
                            step={5}
                            aria-label={`${s.name} хугацаа (минут)`}
                            aria-invalid={invalid}
                            title={s.durationConfigured ? undefined : "Хугацааг баталгаажуулаагүй"}
                            value={draft ?? String(s.duration)}
                            disabled={busy}
                            onChange={(e) => setDrafts((d) => ({ ...d, [s.id]: e.target.value }))}
                            onBlur={() => saveInline(s)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void saveInline(s);
                              }
                              if (e.key === "Escape") setDrafts((d) => withoutKey(d, s.id));
                            }}
                          />
                          <small>мин</small>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={s.active}
                          aria-label={`${s.name} нийтэд харагдах`}
                          className="sm-switch"
                          disabled={busy}
                          onClick={() => save([{ id: s.id, active: !s.active }], `${s.name}: ${s.active ? "нуулаа" : "идэвхжүүллээ"}.`)}
                        >
                          <span />
                        </button>
                        <button type="button" className="sm-edit" aria-label={`Засах · ${s.name}`} title="Засах" onClick={() => onEdit(s)}>
                          <Pencil size={16} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {selected.size > 0 && (
        <div className="sm-bulk" role="group" aria-label="Сонгосон үйлчилгээг засах">
          <strong>{selected.size} сонгосон</strong>
          <span className="sm-bulk-duration">
            <input
              type="number"
              inputMode="numeric"
              min={5}
              max={480}
              step={5}
              aria-label="Сонгосон үйлчилгээний хугацаа (минут)"
              placeholder="Минут"
              value={bulkDuration}
              onChange={(e) => setBulkDuration(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && bulkDuration) void applyBulk();
              }}
            />
            <button type="button" className="erp-primary" disabled={busy || !bulkDuration} onClick={applyBulk}>
              Хугацаа оноох
            </button>
          </span>
          <button
            type="button"
            className="erp-secondary"
            disabled={busy}
            onClick={() =>
              save([...selected].map((id) => ({ id, active: false })), `${selected.size} үйлчилгээг нуулаа.`).then(
                (ok) => ok && setSelected(new Set()),
              )
            }
          >
            Нуух
          </button>
          <button
            type="button"
            className="erp-secondary"
            disabled={busy}
            onClick={() =>
              save([...selected].map((id) => ({ id, active: true })), `${selected.size} үйлчилгээг идэвхжүүллээ.`).then(
                (ok) => ok && setSelected(new Set()),
              )
            }
          >
            Идэвхжүүлэх
          </button>
          <button type="button" className="sm-bulk-close" aria-label="Сонголтыг цуцлах" onClick={() => setSelected(new Set())}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
