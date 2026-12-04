"use client";

import { useState } from "react";
import { Eye, EyeOff, Pencil, Plus, Search } from "lucide-react";
import { validDuration } from "@/lib/tariff-import";
import {
  api,
  Empty,
  Feedback,
  LoadingSkeleton,
  Money,
  useResource,
  type Entity,
} from "../../ui";

type Service = Entity & {
  id: string;
  name: string;
  category: string;
  price: number;
  duration: number;
  durationConfigured: boolean;
  active: boolean;
};

const durationError = "5–480 минут, 5-д хуваагддаг тоо оруулна уу.";
const withoutKey = (record: Record<string, string>, key: string) => {
  const next = { ...record };
  delete next[key];
  return next;
};

/**
 * Admin service manager: search/filter, inline duration editing, bulk
 * duration for selected rows, and hide/show (active) without deleting.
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
  const request = useResource<{ items: Service[]; unconfigured: number }>(
    "/api/erp/services-admin",
    version + refresh,
  );
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<"all" | "unset" | "active" | "hidden">(
    "all",
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDuration, setBulkDuration] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (request.error)
    return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;

  const all = request.data.items;
  const categories = [...new Set(all.map((s) => s.category))].sort();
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
  const activeCount = all.filter((s) => s.active).length;
  const allVisibleSelected =
    items.length > 0 && items.every((s) => selected.has(s.id));

  async function save(
    changes: { id: string; duration?: number; active?: boolean }[],
    done: string,
  ) {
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
    if (
      await save(
        ids.map((id) => ({ id, duration: value })),
        `${ids.length} үйлчилгээнд ${value} минут оноолоо.`,
      )
    ) {
      setSelected(new Set());
      setBulkDuration("");
    }
  }

  function toggleAllVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const s of items) {
        if (allVisibleSelected) next.delete(s.id);
        else next.add(s.id);
      }
      return next;
    });
  }

  return (
    <div className="erp-panel data-panel services-manager">
      <div className="data-panel-header">
        <h2>Үйлчилгээ</h2>
        <span>
          Нийт {all.length} · идэвхтэй {activeCount} · нуусан{" "}
          {all.length - activeCount}
        </span>
        <button type="button" className="erp-primary" onClick={onCreate}>
          <Plus size={16} aria-hidden="true" /> Үйлчилгээ нэмэх
        </button>
      </div>

      {request.data.unconfigured > 0 && (
        <p className="services-warning" role="status">
          <strong>{request.data.unconfigured}</strong> үйлчилгээний хугацаа
          тохируулаагүй байна (анхдагч 30 минут).{" "}
          <button type="button" className="link-button" onClick={() => setFilter("unset")}>
            Харуулах
          </button>
        </p>
      )}

      <div className="services-toolbar">
        <label className="services-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Үйлчилгээ хайх"
            placeholder="Нэр, ангиллаар хайх…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Ангилал"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Бүх ангилал</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Шүүлт"
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
        >
          <option value="all">Бүгд</option>
          <option value="unset">Хугацаа тохируулаагүй</option>
          <option value="active">Идэвхтэй</option>
          <option value="hidden">Нуусан</option>
        </select>
      </div>

      {selected.size > 0 && (
        <div className="services-bulk" role="group" aria-label="Олныг нэг дор засах">
          <span>{selected.size} сонгосон</span>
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
          />
          <button type="button" className="erp-primary" disabled={busy || !bulkDuration} onClick={applyBulk}>
            Хугацаа оноох
          </button>
          <button
            type="button"
            className="erp-secondary"
            disabled={busy}
            onClick={() =>
              save(
                [...selected].map((id) => ({ id, active: false })),
                `${selected.size} үйлчилгээг нуулаа.`,
              ).then((ok) => ok && setSelected(new Set()))
            }
          >
            Нуух
          </button>
          <button type="button" className="erp-secondary" onClick={() => setSelected(new Set())}>
            Цуцлах
          </button>
        </div>
      )}

      {error && <Feedback>{error}</Feedback>}
      {message && (
        <p className="reception-success" role="status">
          {message}
        </p>
      )}

      {items.length === 0 ? (
        <Empty />
      ) : (
        <div className="erp-table-wrap" role="region" aria-label="Үйлчилгээний хүснэгт" tabIndex={0}>
          <table className="erp-table services-table">
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Харагдаж буйг бүгдийг сонгох"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                  />
                </th>
                <th scope="col">Үйлчилгээ</th>
                <th scope="col">Үнэ</th>
                <th scope="col">Хугацаа (мин)</th>
                <th scope="col">Төлөв</th>
                <th scope="col" className="actions-heading">
                  Үйлдэл
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => {
                const draft = drafts[s.id];
                const invalid = draft !== undefined && !validDuration(Number(draft));
                return (
                  <tr key={s.id} className={s.active ? "" : "is-muted"}>
                    <td data-label="Сонгох">
                      <input
                        type="checkbox"
                        aria-label={`${s.name} сонгох`}
                        checked={selected.has(s.id)}
                        onChange={() =>
                          setSelected((current) => {
                            const next = new Set(current);
                            if (next.has(s.id)) next.delete(s.id);
                            else next.add(s.id);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td data-label="Үйлчилгээ">
                      <strong>{s.name}</strong>
                      <small className="category-tag">{s.category}</small>
                    </td>
                    <td data-label="Үнэ">
                      <Money value={s.price} />
                    </td>
                    <td data-label="Хугацаа">
                      <div className="duration-cell">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={5}
                          max={480}
                          step={5}
                          aria-label={`${s.name} хугацаа (минут)`}
                          aria-invalid={invalid}
                          value={draft ?? String(s.duration)}
                          disabled={busy}
                          onChange={(e) =>
                            setDrafts((d) => ({ ...d, [s.id]: e.target.value }))
                          }
                          onBlur={() => saveInline(s)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void saveInline(s);
                            }
                            if (e.key === "Escape")
                              setDrafts((d) => withoutKey(d, s.id));
                          }}
                        />
                        {!s.durationConfigured && (
                          <span className="duration-unset" title="Админ хугацааг баталгаажуулаагүй">
                            Хугацаа тохируулаагүй
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Төлөв">
                      <span className={`badge ${s.active ? "badge-confirmed" : "badge-cancelled"}`}>
                        {s.active ? "Идэвхтэй" : "Нуусан"}
                      </span>
                    </td>
                    <td data-label="Үйлдэл">
                      <div className="row-actions">
                        <button
                          type="button"
                          title={s.active ? "Нуух" : "Идэвхжүүлэх"}
                          aria-label={`${s.active ? "Нуух" : "Идэвхжүүлэх"} · ${s.name}`}
                          disabled={busy}
                          onClick={() =>
                            save(
                              [{ id: s.id, active: !s.active }],
                              `${s.name}: ${s.active ? "нуулаа" : "идэвхжүүллээ"}.`,
                            )
                          }
                        >
                          {s.active ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                        <button
                          type="button"
                          title="Засах"
                          aria-label={`Засах · ${s.name}`}
                          onClick={() => onEdit(s)}
                        >
                          <Pencil size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
