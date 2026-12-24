"use client";
import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ButtonHTMLAttributes,
} from "react";
import { X, Search } from "lucide-react";
import PasswordInput from "../components/password-input";
import ToothPicker from "../components/tooth-picker";
import ImageUpload from "../components/image-upload";
import { ServicePicker } from "./shared/service-picker";
import { money, methodNames, roleNames, statusNames } from "@/lib/domain";
export type Entity = {
  id: string;
  name?: string;
  phone?: string;
  email?: string;
  approvalStatus?: "PENDING" | "APPROVED" | "REJECTED";
  author?: Entity;
  sourceDoctor?: Entity;
  targetDoctor?: Entity;
  notes?: Entity[];
  transfers?: Entity[];
  category?: string;
  description?: string;
  price?: number;
  duration?: number;
  doctorIds?: string[];
  active?: boolean;
  specialty?: string;
  bio?: string;
  imageUrl?: string;
  telegramChatId?: string;
  userId?: string;
  birthDate?: string;
  contactName?: string;
  guardianName?: string;
  guardianPhone?: string;
  gender?: string;
  address?: string;
  allergies?: string;
  medicalHistory?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  status?: string;
  note?: string;
  patientId?: string;
  doctorId?: string;
  serviceId?: string;
  appointmentId?: string;
  repeatOfId?: string;
  weekday?: number;
  kind?: string;
  reason?: string;
  replacesId?: string | null;
  diagnosis?: string;
  procedure?: string;
  tooth?: number;
  amount?: number;
  method?: string;
  methodName?: string;
  title?: string;
  type?: string;
  content?: string;
  consentName?: string;
  sku?: string;
  unit?: string;
  quantity?: number;
  minimum?: number;
  supplier?: string;
  role?: keyof typeof roleNames;
  createdAt?: string;
  voidedAt?: string;
  key?: string;
  value?: string;
  action?: string;
  entity?: string;
  entityId?: string;
  actorId?: string;
  patient?: Entity;
  doctor?: Entity;
  service?: Entity;
  categoryId?: string | null;
  user?: Entity;
  appointment?: Entity;
  appointments?: Entity[];
  treatments?: Entity[];
  payments?: Entity[];
  movements?: Entity[];
};
export type Option = { value: string; label: string };
export type Field = {
  key: string;
  label: string;
  type?:
    | "text"
    | "tel"
    | "email"
    | "number"
    | "date"
    | "time"
    | "password"
    | "textarea"
    | "select"
    | "patient"
    | "checkbox"
    | "image"
    | "teeth"
    | "service"
    | "multiselect";
  imagePurpose?: "doctors" | "services" | "logo";
  required?: boolean;
  options?: Option[];
  /** type "service": full service rows (price, duration, category). */
  services?: Entity[];
  default?: string | number | boolean;
  min?: number;
  max?: number;
  hint?: string;
  section?: string;
  minLength?: number;
  maxLength?: number;
};
export async function api<T>(
  url: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(url, {
    method,
    signal,
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Үйлдэл амжилтгүй.");
  if (
    method !== "GET" &&
    /^\/api\/erp\/(schedules|leaves|schedule-week|leave-review)/.test(url)
  )
    window.dispatchEvent(new Event("bb-roster-update"));
  return json;
}

const swrCache = new Map<string, unknown>();
const swrListeners = new Map<string, Set<(data: unknown) => void>>();

export function mutateResource<T>(
  url: string,
  data?: T | ((prev: T | undefined) => T | undefined),
) {
  if (data !== undefined) {
    const prev = swrCache.get(url) as T | undefined;
    const next =
      typeof data === "function"
        ? (data as (p: T | undefined) => T | undefined)(prev)
        : data;
    if (next !== undefined) {
      swrCache.set(url, next);
      swrListeners.get(url)?.forEach((fn) => fn(next));
    }
  }
}

/** Stale-While-Revalidate (SWR): retains cached data during background sync, no full-page skeleton flicker. */
export function useResource<T>(url: string | null, refresh = 0) {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<T | undefined>(() =>
    url ? (swrCache.get(url) as T | undefined) : undefined,
  );
  const [error, setError] = useState<string | undefined>(undefined);
  // Manual revalidation (mutate) flag; background fetches are tracked by key.
  const [isMutating, setIsValidating] = useState(false);
  const requestKey = url ? `${url}#${refresh}#${attempt}` : "";
  const [settledKey, setSettledKey] = useState("");
  const isValidating = isMutating || (Boolean(requestKey) && settledKey !== requestKey);

  const [prevUrl, setPrevUrl] = useState(url);
  if (url !== prevUrl) {
    setPrevUrl(url);
    setData(url ? (swrCache.get(url) as T | undefined) : undefined);
    setError(undefined);
    setIsValidating(false);
  }

  useEffect(() => {
    if (!url) return;
    const listener = (val: unknown) => setData(val as T);
    let set = swrListeners.get(url);
    if (!set) {
      set = new Set();
      swrListeners.set(url, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set?.size === 0) swrListeners.delete(url);
    };
  }, [url]);

  useEffect(() => {
    if (!url) return; // state was already cleared during render
    const key = `${url}#${refresh}#${attempt}`;
    const controller = new AbortController();
    api<T>(url, "GET", undefined, controller.signal)
      .then((fresh) => {
        if (!controller.signal.aborted) {
          swrCache.set(url, fresh);
          setData(fresh);
          setError(undefined);
          setSettledKey(key);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message);
          setSettledKey(key);
        }
      });
    return () => {
      controller.abort();
    };
  }, [url, refresh, attempt]);

  const mutate = useCallback(
    async (
      updater?: T | ((prev: T | undefined) => T | undefined),
      revalidate = true,
    ): Promise<T | undefined> => {
      if (!url) return undefined;
      let nextData = data;
      if (updater !== undefined) {
        const computed =
          typeof updater === "function"
            ? (updater as (p: T | undefined) => T | undefined)(data)
            : updater;
        if (computed !== undefined) {
          nextData = computed;
          swrCache.set(url, nextData);
          setData(nextData);
          swrListeners.get(url)?.forEach((fn) => fn(nextData));
        }
      }
      if (revalidate) {
        setIsValidating(true);
        try {
          const fresh = await api<T>(url, "GET");
          swrCache.set(url, fresh);
          setData(fresh);
          setError(undefined);
          swrListeners.get(url)?.forEach((fn) => fn(fresh));
          return fresh;
        } catch (err) {
          setError((err as Error).message);
          if (updater !== undefined) {
            setData(data);
            if (data !== undefined) swrCache.set(url, data);
          }
          throw err;
        } finally {
          setIsValidating(false);
        }
      }
      return nextData;
    },
    [url, data],
  );

  return {
    data,
    error,
    loading: !!url && data === undefined && !error,
    isValidating,
    mutate,
    retry: () => setAttempt((v) => v + 1),
  };
}
export function useMessage(duration = 4000) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), duration);
    return () => clearTimeout(timer);
  }, [message, duration]);
  return [message, setMessage] as const;
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={`erp-badge badge-${value.toLowerCase()}`}>
      {statusNames[value] ||
        methodNames[value] ||
        roleNames[value as keyof typeof roleNames] ||
        value}
    </span>
  );
}
export function Empty({
  text = "Бүртгэл одоогоор байхгүй байна.",
}: {
  text?: string;
}) {
  return (
    <div className="erp-empty">
      <span aria-hidden="true">◇</span>
      <strong>{text}</strong>
      <p>Шинэ мэдээлэл бүртгэхэд энд харагдана.</p>
    </div>
  );
}
export function Money({ value }: { value: number }) {
  return <span className="money-value">{money(value)}</span>;
}
export function PatientPicker({
  value,
  onChange,
  id,
  required,
  describedBy,
  invalid,
}: {
  value: string;
  id: string;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Entity[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      api<{ items: Entity[] }>(
        `/api/erp/patients?q=${encodeURIComponent(search)}`,
      )
        .then((r) => {
          if (alive) {
            setItems(r.items);
            setError("");
          }
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [search]);
  return (
    <div className="patient-picker">
      <div>
        <Search size={16} />
        <input
          placeholder="Нэр, утас, өвчтөний ID…"
          aria-label="Өвчтөн хайх"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <select
        id={id}
        required={required}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        value={value}
        onInput={(e) => onChange(e.currentTarget.value)}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Өвчтөн сонгох</option>
        {items.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {p.phone}
          </option>
        ))}
        {value && !items.some((p) => p.id === value) && (
          <option value={value}>Сонгосон өвчтөн</option>
        )}
      </select>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
type FormGuard = { busy: boolean };
const ModalGuard = createContext<{
  update: (id: string, next: FormGuard | null) => void;
  requestClose: () => void;
} | null>(null);
export function useModalGuard(busy: boolean) {
  const id = useId();
  const context = useContext(ModalGuard);
  const update = context?.update;
  useEffect(() => {
    update?.(id, { busy });
    return () => update?.(id, null);
  }, [update, id, busy]);
  return context?.requestClose;
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [guards, setGuards] = useState<Record<string, FormGuard>>({});
  const guard = {
    busy: Object.values(guards).some((g) => g.busy),
  };
  const update = useCallback(
    (id: string, next: FormGuard | null) =>
      setGuards((current) => {
        const result = { ...current };
        if (next) result[id] = next;
        else delete result[id];
        return result;
      }),
    [],
  );
  const titleId = useId();
  const [dismiss, setDismiss] = useState("");
  const requestClose = () => {
    if (guard.busy) {
      setDismiss("Хадгалж дуустал түр хүлээнэ үү.");
      return;
    }
    onClose();
  };
  useEffect(() => {
    const element = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => {
      element?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="erp-modal"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="modal-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" aria-label="Хаах" onClick={requestClose}>
          <X size={20} />
        </button>
      </div>
      {dismiss && guard.busy && (
        <div className="modal-dismiss" role="alert">
          <p>{dismiss}</p>
        </div>
      )}
      <ModalGuard.Provider value={{ update, requestClose }}>
        <div className="modal-body">{children}</div>
      </ModalGuard.Provider>
    </dialog>
  );
}
export function Button({
  variant = "primary",
  type = "button",
  busy = false,
  children,
  disabled,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  busy?: boolean;
}) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`erp-${variant} ${className}`}
    >
      {busy ? "Түр хүлээнэ үү…" : children}
    </button>
  );
}
export function Pagination({
  page,
  count,
  total,
  pageSize = 50,
  onPage,
  busy = false,
}: {
  page: number;
  count: number;
  total?: number;
  pageSize?: number;
  onPage: (page: number) => void;
  busy?: boolean;
}) {
  return (
    <nav className="table-pagination" aria-label="Хуудас сонгох">
      <span>
        {page}-р хуудас
        {total !== undefined
          ? ` · Нийт ${total} бүртгэл`
          : ` · ${count} бүртгэл`}
      </span>
      <div>
        <Button
          variant="secondary"
          disabled={busy || page === 1}
          onClick={() => onPage(page - 1)}
          aria-label="Өмнөх хуудас"
        >
          ‹
        </Button>
        <Button
          variant="secondary"
          disabled={
            busy ||
            (total !== undefined ? page * pageSize >= total : count < pageSize)
          }
          onClick={() => onPage(page + 1)}
          aria-label="Дараах хуудас"
        >
          ›
        </Button>
      </div>
    </nav>
  );
}
export function Feedback({
  children,
  retry,
  kind = "error",
}: {
  children: React.ReactNode;
  retry?: () => void;
  kind?: "error" | "success";
}) {
  return (
    <div
      className={kind === "error" ? "erp-alert" : "erp-toast"}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
      {retry && (
        <Button variant="secondary" onClick={retry}>
          Дахин оролдох
        </Button>
      )}
    </div>
  );
}
export function LoadingSkeleton({
  label = "Мэдээлэл ачаалж байна…",
}: {
  label?: string;
}) {
  return (
    <div className="erp-skeleton" role="status" aria-label={label}>
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
export const TREATMENT_TEMPLATES = [
  {
    label: "Цоорлын ломбо",
    match: "ломбо",
    diagnosis: "K02.1 Тугалмайн цоорол",
    procedure:
      "Цоорсон хэсгийг цэвэрлэж, пааланг сийлэн бондинг түрхэж, фото ломбоор сэргээн өнгөлөв.",
  },
  {
    label: "Сувгийн эмчилгээ 1-р шат",
    match: "суваг",
    diagnosis: "K04.0 Зөөлцийн үрэвсэл",
    procedure:
      "Зөөлцийг авч, сувгийг механик болон химийн аргаар боловсруулан ариутгаж, эмийн түрхлэг хийж түр ломбо тавив.",
  },
  {
    label: "Түүш цэвэрлэгээ & Өнгөлгөө",
    match: "чулуу",
    diagnosis: "K05.1 Буйлны архаг үрэвсэл",
    procedure:
      "Бүх шүдний хатуу болон зөөлөн өнгөр, чулууг хэт авиан аппаратаар түүж, Air-flow өнгөлөгч оогоор өнгөлөв.",
  },
  {
    label: "Шүд авалт",
    match: "шүд авалт",
    diagnosis: "K04.7 Периодонтит / Сурвалжийн хугарал",
    procedure:
      "Хэсгийн мэдээ алдуулалт хийж, шүдийг гэмтэл багатай аргаар авч, түүшин сэртэнг цэвэрлэн хөвөн хавчуулав.",
  },
];

export function EntityForm({
  fields,
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Хадгалах",
  destructive = false,
}: {
  fields: Field[];
  initial?: Record<string, unknown>;
  onSubmit: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
  submitLabel?: string;
  destructive?: boolean;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      fields.map((f) => [
        f.key,
        initial?.[f.key] ??
          f.default ??
          (f.type === "checkbox" ? true : f.type === "multiselect" ? [] : ""),
      ]),
    ),
  );
  function setFieldValue(key: string, value: unknown) {
    setValues((current) => ({ ...current, [key]: value }));
  }
  const formId = useId();
  const guard = useContext(ModalGuard);
  const errorRef = useRef<HTMLDivElement>(null);
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  useModalGuard(busy || uploading);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function cancel() {
    if (busy || uploading) return;
    if (guard) guard.requestClose();
    else onCancel();
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = { ...values };
      fields.forEach((f) => {
        if (f.type === "number")
          data[f.key] = values[f.key] === "" ? null : Number(values[f.key]);
        if (
          !f.required &&
          values[f.key] === "" &&
          ["password"].includes(f.type || "")
        )
          delete data[f.key];
      });
      await onSubmit(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Алдаа гарлаа.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="entity-form"
      onSubmit={submit}
      aria-busy={busy || uploading}
      onInvalid={(e) => {
        const target = e.target as HTMLInputElement;
        setInvalid((old) => ({
          ...old,
          [target.id]: target.validationMessage,
        }));
      }}
      // Native selects emit input before change. Rerendering during input
      // restores the old controlled value before their change handler reads it.
      onChange={(e) => {
        const target = e.target;
        if (
          (target instanceof HTMLInputElement ||
            target instanceof HTMLSelectElement ||
            target instanceof HTMLTextAreaElement) &&
          target.validity.valid
        ) {
          const id = target.id;
          setInvalid((old) => (old[id] ? { ...old, [id]: "" } : old));
        }
      }}
    >
      <fieldset disabled={busy || uploading} className="form-fields">
        {fields.some((f) => f.key === "diagnosis") &&
          fields.some((f) => f.key === "procedure") && (
            <div className="treatment-templates-bar">
              <span className="templates-label">Эмчилгээний бэлэн загварууд (1 товшилтоор бөглөх):</span>
              <div className="templates-buttons">
                {TREATMENT_TEMPLATES.map((t) => (
                  <button
                    type="button"
                    key={t.label}
                    className="template-btn"
                    onClick={() => {
                      // Also pick the matching service if none is chosen yet.
                      const serviceField = fields.find((f) => f.key === "serviceId");
                      const service = serviceField?.options?.find((o) =>
                        String(o.label).toLowerCase().includes(t.match),
                      );
                      setValues((curr) => ({
                        ...curr,
                        diagnosis: t.diagnosis,
                        procedure: t.procedure,
                        ...(service && !curr.serviceId ? { serviceId: service.value } : {}),
                      }));
                    }}
                  >
                    + {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        <div className="form-grid">
          {fields.map((f, index) => {
            const Container = "div";
            const id = `${formId}-${f.key}`;
            const hintId = `${id}-hint`;
            const errorId = `${id}-error`;
            const control = {
              id,
              name: f.key,
              "aria-describedby":
                [f.hint ? hintId : "", invalid[id] ? errorId : ""]
                  .filter(Boolean)
                  .join(" ") || undefined,
              "aria-invalid": invalid[id] ? true : undefined,
            };
            return (
              <Fragment key={f.key}>
                {f.section && fields[index - 1]?.section !== f.section && (
                  <div className="form-section-title field-wide">
                    <h3>{f.section}</h3>
                  </div>
                )}
                <Container
                  className={
                    f.type === "textarea" ||
                    f.type === "patient" ||
                    f.type === "image" ||
                    f.type === "teeth" ||
                    f.type === "service" ||
                    f.type === "multiselect"
                      ? "field-wide"
                      : ""
                  }
                >
                  <label
                    htmlFor={
                      !["teeth", "multiselect", "image"].includes(f.type || "")
                        ? id
                        : undefined
                    }
                    id={`${id}-label`}
                  >
                    {f.label}
                    {f.required && <b aria-hidden="true"> *</b>}
                  </label>
                  {f.type === "teeth" ? (
                    <ToothPicker
                      value={String(values[f.key] || "")}
                      onChange={(v) => setFieldValue(f.key, v)}
                    />
                  ) : f.type === "multiselect" ? (
                    <div
                      className="doctor-checklist"
                      role="group"
                      aria-labelledby={`${id}-label`}
                    >
                      {f.options?.map((o) => (
                        <label key={o.value}>
                          <input
                            type="checkbox"
                            checked={(values[f.key] as string[]).includes(
                              o.value,
                            )}
                            onChange={(e) => {
                              const old = values[f.key] as string[];
                              setValues({
                                ...values,
                                [f.key]: e.target.checked
                                  ? [...old, o.value]
                                  : old.filter((v) => v !== o.value),
                              });
                            }}
                          />
                          {o.label}
                        </label>
                      ))}
                    </div>
                  ) : f.type === "image" ? (
                    <ImageUpload
                      value={String(values[f.key] || "")}
                      purpose={f.imagePurpose}
                      onBusyChange={setUploading}
                      onChange={(value) => setFieldValue(f.key, value)}
                    />
                  ) : f.type === "patient" ? (
                    <PatientPicker
                      id={id}
                      required={f.required}
                      describedBy={control["aria-describedby"]}
                      invalid={control["aria-invalid"]}
                      value={String(values[f.key] || "")}
                      onChange={(v) => setFieldValue(f.key, v)}
                    />
                  ) : f.type === "service" ? (
                    <ServicePicker
                      id={id}
                      services={f.services || []}
                      required={f.required}
                      describedBy={control["aria-describedby"]}
                      invalid={control["aria-invalid"]}
                      value={String(values[f.key] || "")}
                      onChange={(svc) =>
                        setValues((curr) => ({
                          ...curr,
                          [f.key]: svc?.id || "",
                          // Prefill the charge from the price list while it is still empty.
                          ...(svc &&
                          fields.some((x) => x.key === "amount") &&
                          (curr.amount === "" || curr.amount === undefined || Number(curr.amount) === 0)
                            ? { amount: Number(svc.price || 0) }
                            : {}),
                        }))
                      }
                    />
                  ) : f.type === "select" ? (
                    <select
                      {...control}
                      required={f.required}
                      value={String(values[f.key])}
                      onInput={(e) =>
                        setFieldValue(f.key, e.currentTarget.value)
                      }
                      onChange={(e) => setFieldValue(f.key, e.target.value)}
                    >
                      <option value="">Сонгох</option>
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      {...control}
                      rows={3}
                      required={f.required}
                      maxLength={f.maxLength ?? 30000}
                      value={String(values[f.key])}
                      onChange={(e) => setFieldValue(f.key, e.target.value)}
                    />
                  ) : f.type === "checkbox" ? (
                    <input
                      {...control}
                      type="checkbox"
                      checked={Boolean(values[f.key])}
                      onChange={(e) => setFieldValue(f.key, e.target.checked)}
                    />
                  ) : f.type === "password" ? (
                    <PasswordInput
                      {...control}
                      required={f.required}
                      minLength={8}
                      maxLength={72}
                      value={String(values[f.key] ?? "")}
                      onChange={(e) => setFieldValue(f.key, e.target.value)}
                      autoComplete="new-password"
                      visibilityLabel={f.label}
                    />
                  ) : (
                    <input
                      {...control}
                      type={f.type || "text"}
                      required={f.required}
                      min={f.min}
                      max={f.max}
                      minLength={f.minLength}
                      maxLength={f.maxLength ?? 1000}
                      value={String(values[f.key] ?? "")}
                      onChange={(e) => setFieldValue(f.key, e.target.value)}
                      autoComplete="off"
                    />
                  )}{" "}
                  {f.hint && <small id={hintId}>{f.hint}</small>}
                  {invalid[id] && (
                    <small id={errorId} className="field-error">
                      {invalid[id]}
                    </small>
                  )}
                </Container>
              </Fragment>
            );
          })}
        </div>
      </fieldset>
      {error && (
        <div className="erp-alert" role="alert" tabIndex={-1} ref={errorRef}>
          {error}
        </div>
      )}
      <div className="form-footer">
        <button
          type="button"
          className="erp-secondary"
          disabled={busy || uploading}
          onClick={cancel}
        >
          Болих
        </button>
        <button
          className={destructive ? "erp-destructive" : "erp-primary"}
          disabled={busy || uploading}
        >
          {busy ? "Хадгалж байна…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

/**
 * Copies each column header onto its cells as `data-label`, so tables can be
 * shown as labelled cards on phones (see .erp-table / .reception-table CSS).
 */
export function useTableLabels(
  ref: React.RefObject<HTMLTableElement | null>,
  headers: readonly string[],
) {
  useEffect(() => {
    const table = ref.current;
    if (!table) return;
    const apply = () =>
      table.querySelectorAll("tbody tr").forEach((row) =>
        Array.from(row.children).forEach((cell, index) => {
          if (headers[index] && !cell.hasAttribute("data-label"))
            cell.setAttribute("data-label", headers[index]);
        }),
      );
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(table, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [ref, headers]);
}
