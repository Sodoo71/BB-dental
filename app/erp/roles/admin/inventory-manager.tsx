"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, ClipboardCheck, Minus, Package, PackageX, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { clinicTimestamp } from "@/lib/domain";
import { api, Button, Feedback, LoadingSkeleton, Modal, Pagination, useModalGuard, useResource } from "../../ui";
import "./inventory.css";

type Movement = { id: string; quantity: number; reason: string; createdAt: string };
type Item = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  minimum: number;
  supplier: string;
  movements: Movement[];
  usedIn: { quantity: number; service: { id: string; name: string } }[];
};
type Payload = { items: Item[]; total: number; summary: { all: number; low: number; out: number } };
type Filter = "all" | "low";

const UNITS = ["ш", "хайрцаг", "багц", "боодол", "мл", "л", "г", "кг", "ампул", "шприц"];
const stockState = (i: Pick<Item, "quantity" | "minimum">) =>
  i.quantity <= 0 ? "out" : i.quantity <= i.minimum ? "low" : "ok";
const stateLabel = { out: "Дууссан", low: "Дуусах дөхсөн", ok: "Хангалттай" } as const;

/**
 * Admin inventory: status tabs with counts, one toolbar, a list that shows
 * stock against its minimum, where each item is used (BOM) and its last
 * movement. Stock changes go through a guided in / out / count dialog.
 */
export default function InventoryManager({
  version,
  canManage,
  onChanged,
}: {
  version: number;
  canManage: boolean;
  onChanged: (message: string) => void;
}) {
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<
    | { kind: "item"; item?: Item }
    | { kind: "stock"; item: Item }
    | { kind: "delete"; item: Item }
    | null
  >(null);

  // Debounce typing so every keystroke does not hit the API.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const params = new URLSearchParams({ q: query, page: String(page) });
  if (filter === "low") params.set("low", "1");
  const request = useResource<Payload>(`/api/erp/inventory?${params}`, version + refresh);
  const done = (message: string) => {
    setDialog(null);
    setRefresh((r) => r + 1);
    onChanged(message);
  };

  const summary = request.data?.summary;
  const items = request.data?.items || [];

  return (
    <div className="inv">
      <div className="inv-stats">
        <Stat icon={Package} tone="neutral" label="Нийт бараа" value={summary?.all} />
        <Stat icon={AlertTriangle} tone="warn" label="Дуусах дөхсөн" value={summary ? summary.low - summary.out : undefined} hint="Доод нөөцөд хүрсэн" />
        <Stat icon={PackageX} tone="bad" label="Дууссан" value={summary?.out} hint="Үлдэгдэл 0" />
      </div>

      <div className="inv-toolbar">
        <div className="inv-tabs" role="tablist" aria-label="Барааны шүүлтүүр">
          {(
            [
              ["all", "Бүгд", summary?.all],
              ["low", "Нөөц бага", summary?.low],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {label}
              {count !== undefined && <span>{count}</span>}
            </button>
          ))}
        </div>
        <label className="inv-search">
          <Search size={16} />
          <input
            aria-label="Бараа хайх"
            placeholder="Нэр, код, нийлүүлэгч…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {canManage && (
          <Button onClick={() => setDialog({ kind: "item" })}>
            <Plus size={17} /> Бараа нэмэх
          </Button>
        )}
      </div>

      {request.error ? (
        <Feedback retry={request.retry}>{request.error}</Feedback>
      ) : !request.data ? (
        <LoadingSkeleton />
      ) : !items.length ? (
        <div className="inv-empty">
          <Package size={28} />
          <strong>{query || filter === "low" ? "Тохирох бараа олдсонгүй" : "Бараа бүртгэгдээгүй байна"}</strong>
          <p>
            {query || filter === "low"
              ? "Хайлт эсвэл шүүлтүүрээ өөрчилж үзнэ үү."
              : "Эмчилгээнд хэрэглэдэг материалаа нэмээд үлдэгдлийг нь хянаарай."}
          </p>
          {canManage && !query && filter === "all" && (
            <Button onClick={() => setDialog({ kind: "item" })}>
              <Plus size={17} /> Эхний бараагаа нэмэх
            </Button>
          )}
        </div>
      ) : (
        <div className="inv-panel">
          <div className="inv-head" aria-hidden="true">
            <span>Бараа</span>
            <span>Үлдэгдэл</span>
            <span>Ашиглагддаг үйлчилгээ</span>
            <span>Сүүлийн хөдөлгөөн</span>
            <span />
          </div>
          <ul className="inv-list">
            {items.map((item) => (
              <Row
                key={item.id}
                item={item}
                canManage={canManage}
                onStock={() => setDialog({ kind: "stock", item })}
                onEdit={() => setDialog({ kind: "item", item })}
                onDelete={() => setDialog({ kind: "delete", item })}
              />
            ))}
          </ul>
          {request.data.total > 50 && (
            <Pagination page={page} count={items.length} total={request.data.total} onPage={setPage} busy={request.isValidating} />
          )}
        </div>
      )}

      {dialog?.kind === "item" && (
        <Modal title={dialog.item ? "Бараа засах" : "Шинэ бараа нэмэх"} onClose={() => setDialog(null)}>
          <ItemForm item={dialog.item} onCancel={() => setDialog(null)} onSaved={done} />
        </Modal>
      )}
      {dialog?.kind === "stock" && (
        <Modal title="Үлдэгдэл өөрчлөх" onClose={() => setDialog(null)}>
          <StockForm item={dialog.item} onCancel={() => setDialog(null)} onSaved={done} />
        </Modal>
      )}
      {dialog?.kind === "delete" && (
        <Modal title="Бараа устгах" onClose={() => setDialog(null)}>
          <DeleteConfirm item={dialog.item} onCancel={() => setDialog(null)} onDone={done} />
        </Modal>
      )}
    </div>
  );
}

function Stat({
  icon: Icon,
  tone,
  label,
  value,
  hint,
}: {
  icon: typeof Package;
  tone: "neutral" | "warn" | "bad";
  label: string;
  value?: number;
  hint?: string;
}) {
  return (
    <div className={`inv-stat is-${tone}`}>
      <span className="inv-stat-icon">
        <Icon size={18} />
      </span>
      <div>
        <small>{label}</small>
        <strong>{value ?? "—"}</strong>
        {hint && <em>{hint}</em>}
      </div>
    </div>
  );
}

function Row({
  item,
  canManage,
  onStock,
  onEdit,
  onDelete,
}: {
  item: Item;
  canManage: boolean;
  onStock: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const state = stockState(item);
  // Bar scale: twice the minimum is "full", so the minimum sits at the midpoint.
  const scale = Math.max(item.minimum * 2, item.quantity, 1);
  const last = item.movements[0];
  return (
    <li className={`inv-row is-${state}`}>
      <div className="inv-item">
        <strong>{item.name}</strong>
        <span>
          <code>{item.sku}</code>
          {item.supplier && <> · {item.supplier}</>}
        </span>
      </div>
      <div className="inv-stock">
        <div className="inv-stock-top">
          <b>
            {item.quantity} <small>{item.unit}</small>
          </b>
          <span className={`inv-badge is-${state}`}>
            {state !== "ok" && <AlertTriangle size={12} />}
            {stateLabel[state]}
          </span>
        </div>
        <div className="inv-meter" title={`Доод нөөц: ${item.minimum} ${item.unit}`}>
          <span style={{ width: `${Math.min(100, (item.quantity / scale) * 100)}%` }} />
          {item.minimum > 0 && <i style={{ left: `${(item.minimum / scale) * 100}%` }} />}
        </div>
        <small className="inv-min">Доод нөөц {item.minimum} {item.unit}</small>
      </div>
      <div className={`inv-bom ${item.usedIn.length ? "" : "is-empty"}`}>
        {item.usedIn.length ? (
          <>
            {item.usedIn.slice(0, 2).map((u) => (
              <span key={u.service.id} className="inv-chip" title={`${u.service.name}: ${u.quantity} ${item.unit} / эмчилгээ`}>
                {u.service.name} <b>×{u.quantity}</b>
              </span>
            ))}
            {item.usedIn.length > 2 && (
              <span className="inv-chip is-more" title={item.usedIn.slice(2).map((u) => u.service.name).join(", ")}>
                +{item.usedIn.length - 2}
              </span>
            )}
          </>
        ) : (
          <span className="inv-muted">BOM-д холбоогүй</span>
        )}
      </div>
      <div className="inv-last">
        {last ? (
          <>
            <span className={last.quantity > 0 ? "inv-in" : "inv-out"}>
              {last.quantity > 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
              {last.quantity > 0 ? "+" : ""}
              {last.quantity} {item.unit}
            </span>
            <small>
              {last.reason} · {clinicTimestamp(last.createdAt).slice(5)}
            </small>
          </>
        ) : (
          <span className="inv-muted">Хөдөлгөөн байхгүй</span>
        )}
      </div>
      {canManage && (
        <div className="inv-actions">
          <button type="button" className="inv-stock-btn" onClick={onStock}>
            <Plus size={15} /> Орлого / зарлага
          </button>
          <button type="button" className="inv-icon" aria-label={`Засах · ${item.name}`} title="Засах" onClick={onEdit}>
            <Pencil size={16} />
          </button>
          <button type="button" className="inv-icon is-danger" aria-label={`Устгах · ${item.name}`} title="Устгах" onClick={onDelete}>
            <Trash2 size={16} />
          </button>
        </div>
      )}
    </li>
  );
}

function ItemForm({ item, onCancel, onSaved }: { item?: Item; onCancel: () => void; onSaved: (m: string) => void }) {
  const [values, setValues] = useState({
    name: item?.name || "",
    sku: item?.sku || "",
    unit: item?.unit || "ш",
    minimum: String(item?.minimum ?? 5),
    supplier: item?.supplier || "",
    quantity: "0",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useModalGuard(busy);
  const set = (key: keyof typeof values, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  function validate() {
    const next: Record<string, string> = {};
    if (!values.name.trim()) next.name = "Барааны нэрийг оруулна уу.";
    if (!values.sku.trim()) next.sku = "Барааны кодыг оруулна уу.";
    else if (/\s/.test(values.sku.trim())) next.sku = "Кодонд хоосон зай оруулахгүй.";
    if (!values.unit.trim()) next.unit = "Хэмжих нэгжийг сонгоно уу.";
    const min = Number(values.minimum);
    if (values.minimum === "" || !Number.isInteger(min) || min < 0) next.minimum = "0 буюу түүнээс их бүхэл тоо.";
    const qty = Number(values.quantity);
    if (!item && (values.quantity === "" || !Number.isInteger(qty) || qty < 0)) next.quantity = "0 буюу түүнээс их бүхэл тоо.";
    setErrors(next);
    return !Object.keys(next).length;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setError("");
    const payload = {
      name: values.name.trim(),
      sku: values.sku.trim().toUpperCase(),
      unit: values.unit.trim(),
      minimum: Number(values.minimum),
      supplier: values.supplier.trim(),
      ...(item ? {} : { quantity: Number(values.quantity) }),
    };
    try {
      const result = await api<{ restored?: boolean }>(
        `/api/erp/inventory${item ? `/${item.id}` : ""}`,
        item ? "PATCH" : "POST",
        payload,
      );
      onSaved(
        item
          ? "Барааны мэдээлэл шинэчлэгдлээ."
          : result.restored
            ? "Устгагдсан бараа сэргээгдэж, шинэчлэгдлээ."
            : "Шинэ бараа нэмэгдлээ.",
      );
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="inv-form" onSubmit={submit} noValidate>
      <fieldset disabled={busy}>
        <legend>Үндсэн мэдээлэл</legend>
        <Field label="Барааны нэр" required error={errors.name}>
          <input value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Жишээ: Нэг удаагийн бээлий" autoFocus maxLength={200} />
        </Field>
        <div className="inv-form-row">
          <Field label="Барааны код (SKU)" required error={errors.sku} hint="Давхардахгүй дотоод код">
            <input value={values.sku} onChange={(e) => set("sku", e.target.value)} placeholder="GLV-M" maxLength={60} style={{ textTransform: "uppercase" }} />
          </Field>
          <Field label="Нийлүүлэгч" error={errors.supplier}>
            <input value={values.supplier} onChange={(e) => set("supplier", e.target.value)} placeholder="Заавал биш" maxLength={200} />
          </Field>
        </div>
        <Field label="Хэмжих нэгж" required error={errors.unit} group>
          <div className="inv-units">
            {UNITS.map((u) => (
              <button type="button" key={u} aria-pressed={values.unit === u} onClick={() => set("unit", u)}>
                {u}
              </button>
            ))}
            <input
              aria-label="Өөр нэгж"
              placeholder="Өөр…"
              value={UNITS.includes(values.unit) ? "" : values.unit}
              onChange={(e) => set("unit", e.target.value || "ш")}
              maxLength={20}
            />
          </div>
        </Field>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Нөөц</legend>
        <div className="inv-form-row">
          {!item && (
            <Field label="Эхний үлдэгдэл" error={errors.quantity} hint="Одоо агуулахад байгаа тоо">
              <Suffix unit={values.unit}>
                <input type="number" inputMode="numeric" min={0} value={values.quantity} onChange={(e) => set("quantity", e.target.value)} />
              </Suffix>
            </Field>
          )}
          <Field label="Доод нөөц" required error={errors.minimum} hint="Үүнд хүрэхэд анхааруулна">
            <Suffix unit={values.unit}>
              <input type="number" inputMode="numeric" min={0} value={values.minimum} onChange={(e) => set("minimum", e.target.value)} />
            </Suffix>
          </Field>
        </div>
        {item && (
          <p className="inv-form-note">
            Одоогийн үлдэгдэл: <b>{item.quantity} {item.unit}</b>. Үлдэгдлийг “Орлого / зарлага” хэсгээс өөрчилнө — ингэснээр түүх нь хадгалагдана.
          </p>
        )}
      </fieldset>
      {error && (
        <div className="inv-error" role="alert">
          {error}
        </div>
      )}
      <div className="inv-form-actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Болих
        </Button>
        <Button type="submit" busy={busy}>
          {item ? "Өөрчлөлт хадгалах" : "Бараа нэмэх"}
        </Button>
      </div>
    </form>
  );
}

const MODES = {
  in: { label: "Орлого", icon: ArrowDownLeft, reasons: ["Худалдан авалт", "Нийлүүлэгчээс ирсэн", "Буцаалт"] },
  out: { label: "Зарлага", icon: ArrowUpRight, reasons: ["Эмчилгээнд зарцуулсан", "Гэмтсэн / хугацаа дууссан", "Бусад салбарт шилжүүлсэн"] },
  count: { label: "Тооллого", icon: ClipboardCheck, reasons: ["Тооллогын зөрүү"] },
} as const;
type Mode = keyof typeof MODES;

function StockForm({ item, onCancel, onSaved }: { item: Item; onCancel: () => void; onSaved: (m: string) => void }) {
  const [mode, setMode] = useState<Mode>("in");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<string>(MODES.in.reasons[0]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useModalGuard(busy);

  const n = Number(amount);
  const valid = amount !== "" && Number.isInteger(n) && n >= 0 && (mode === "count" || n > 0);
  const delta = !valid ? 0 : mode === "in" ? n : mode === "out" ? -n : n - item.quantity;
  const after = item.quantity + delta;
  const problem = !amount
    ? ""
    : !valid
      ? mode === "count"
        ? "0 буюу түүнээс их бүхэл тоо оруулна уу."
        : "1 буюу түүнээс их бүхэл тоо оруулна уу."
      : after < 0
        ? `Үлдэгдэл хүрэлцэхгүй — хамгийн ихдээ ${item.quantity} ${item.unit} зарлагадна.`
        : mode === "count" && delta === 0
          ? "Тоолсон тоо одоогийн үлдэгдэлтэй ижил байна."
          : "";

  function pick(next: Mode) {
    setMode(next);
    setReason(MODES[next].reasons[0]);
    setAmount(next === "count" ? String(item.quantity) : "");
    setError("");
  }
  const step = (d: number) => setAmount(String(Math.max(0, (Number(amount) || 0) + d)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || problem || !delta) return;
    if (!reason.trim()) {
      setError("Шалтгаанаа бичнэ үү.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/api/erp/movements", "POST", { itemId: item.id, quantity: delta, reason: reason.trim() });
      onSaved(`${item.name}: ${delta > 0 ? "+" : ""}${delta} ${item.unit} — үлдэгдэл ${after} ${item.unit}.`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="inv-form" onSubmit={submit} noValidate>
      <div className="inv-stock-head">
        <div>
          <strong>{item.name}</strong>
          <code>{item.sku}</code>
        </div>
        <div className="inv-stock-now">
          <small>Одоогийн үлдэгдэл</small>
          <b>
            {item.quantity} <small>{item.unit}</small>
          </b>
        </div>
      </div>

      <div className="inv-modes" role="radiogroup" aria-label="Хөдөлгөөний төрөл">
        {(Object.keys(MODES) as Mode[]).map((m) => {
          const Icon = MODES[m].icon;
          return (
            <button type="button" role="radio" key={m} aria-checked={mode === m} className={`is-${m}`} onClick={() => pick(m)} disabled={busy}>
              <Icon size={16} /> {MODES[m].label}
            </button>
          );
        })}
      </div>

      <fieldset disabled={busy}>
        <Field label={mode === "count" ? "Тоолсон бодит тоо" : "Тоо хэмжээ"} required error={problem} group>
          <div className="inv-stepper">
            <button type="button" aria-label="Хасах" onClick={() => step(-1)}>
              <Minus size={16} />
            </button>
            <Suffix unit={item.unit}>
              <input type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus placeholder="0" aria-label={mode === "count" ? "Тоолсон бодит тоо" : "Тоо хэмжээ"} />
            </Suffix>
            <button type="button" aria-label="Нэмэх" onClick={() => step(1)}>
              <Plus size={16} />
            </button>
          </div>
        </Field>
        <Field label="Шалтгаан" required group>
          <div className="inv-reasons">
            {MODES[mode].reasons.map((r) => (
              <button type="button" key={r} aria-pressed={reason === r} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} aria-label="Шалтгааны тайлбар" />
        </Field>
      </fieldset>

      <div className={`inv-preview ${valid && !problem && delta ? "" : "is-idle"}`} aria-live="polite">
        <span>
          {item.quantity} {item.unit}
        </span>
        <span className={delta > 0 ? "inv-in" : delta < 0 ? "inv-out" : ""}>
          {delta > 0 ? "+" : ""}
          {delta}
        </span>
        <span>→</span>
        <b className={after <= item.minimum ? "is-low" : ""}>
          {Math.max(0, after)} {item.unit}
        </b>
        {valid && !problem && after <= item.minimum && <em>Доод нөөцөөс ({item.minimum}) бага болно</em>}
      </div>

      {item.movements.length > 0 && (
        <details className="inv-history">
          <summary>Сүүлийн хөдөлгөөн ({item.movements.length})</summary>
          <ul>
            {item.movements.map((m) => (
              <li key={m.id}>
                <span className={m.quantity > 0 ? "inv-in" : "inv-out"}>
                  {m.quantity > 0 ? "+" : ""}
                  {m.quantity}
                </span>
                <span>{m.reason}</span>
                <small>{clinicTimestamp(m.createdAt)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}

      {error && (
        <div className="inv-error" role="alert">
          {error}
        </div>
      )}
      <div className="inv-form-actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Болих
        </Button>
        <Button type="submit" busy={busy} disabled={!valid || !!problem || !delta}>
          {MODES[mode].label} бүртгэх
        </Button>
      </div>
    </form>
  );
}

function DeleteConfirm({ item, onCancel, onDone }: { item: Item; onCancel: () => void; onDone: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useModalGuard(busy);
  return (
    <div className="inv-form">
      <p className="inv-confirm">
        <b>{item.name}</b> ({item.sku}) жагсаалтаас хасагдана. Хөдөлгөөний түүх хадгалагдана; ижил кодоор дахин нэмбэл сэргэнэ.
      </p>
      {item.usedIn.length > 0 && (
        <div className="inv-error" role="note">
          Энэ бараа {item.usedIn.length} үйлчилгээний BOM-д бүртгэлтэй ({item.usedIn.map((u) => u.service.name).join(", ")}). Устгавал эмчилгээ бүртгэхэд автоматаар хасагдахаа болино.
        </div>
      )}
      {error && (
        <div className="inv-error" role="alert">
          {error}
        </div>
      )}
      <div className="inv-form-actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Болих
        </Button>
        <Button
          variant="destructive"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/api/erp/inventory/${item.id}`, "DELETE");
              onDone(`${item.name} устгагдлаа.`);
            } catch (err) {
              setError((err as Error).message);
              setBusy(false);
            }
          }}
        >
          Устгах
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  required,
  error,
  hint,
  group,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  /** Holds several controls (buttons): a labelled group, not a <label>. */
  group?: boolean;
  children: React.ReactNode;
}) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className={`inv-field ${error ? "has-error" : ""}`} {...(group ? { role: "group", "aria-label": label } : {})}>
      <span className="inv-label">
        {label}
        {required && <i aria-hidden="true">*</i>}
      </span>
      {children}
      {error ? <small className="inv-field-error">{error}</small> : hint ? <small>{hint}</small> : null}
    </Tag>
  );
}

function Suffix({ unit, children }: { unit: string; children: React.ReactNode }) {
  return (
    <span className="inv-suffix">
      {children}
      <em>{unit}</em>
    </span>
  );
}
