"use client";
import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Search, UserPlus, UserRound, X } from "lucide-react";
import { normalizePhone } from "@/lib/domain";
import { api, useResource, type Entity } from "../ui";
import "./patient-picker.css";

const PHONE = /^[5-9]\d{7}$/;

/**
 * One field to find a patient: type a name or phone, tap the result. The
 * choice collapses to a card with «Солих». With `allowCreate` (admin,
 * reception) an unknown patient is registered here with a name and phone.
 */
export function PatientPicker({
  value,
  onChange,
  id,
  required,
  describedBy,
  invalid,
  allowCreate = false,
}: {
  value: string;
  id: string;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
  allowCreate?: boolean;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Entity | null>(null);
  const [active, setActive] = useState(0);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const results = useResource<{ items: Entity[] }>(
    query.length >= 2 ? `/api/erp/patients?q=${encodeURIComponent(query)}` : null,
  );
  // A preselected patient (deep link, repeat visit) is loaded by its id.
  const known = picked?.id === value ? picked : null;
  const loaded = useResource<Entity>(value && !known ? `/api/erp/patients/${value}` : null);
  const patient = known || (value ? loaded.data : undefined);
  const settled = query === search.trim() && !results.loading;
  const items = query.length >= 2 ? (results.data?.items ?? []).slice(0, 8) : [];

  function choose(p: Entity) {
    setPicked(p);
    setSearch("");
    setQuery("");
    setCreating(false);
    setError("");
    onChange(p.id);
  }
  function clear() {
    setPicked(null);
    onChange("");
    requestAnimationFrame(() => input.current?.focus());
  }
  function startCreate() {
    const digits = normalizePhone(search);
    const isPhone = !/\p{L}/u.test(search) && digits.length >= 4;
    setName(isPhone ? "" : search.trim());
    setPhone(isPhone ? digits.slice(0, 8) : "");
    setError("");
    setCreating(true);
  }
  async function create() {
    if (name.trim().length < 2) return setError("Өвчтөний нэрийг оруулна уу.");
    if (!PHONE.test(normalizePhone(phone))) return setError("Утасны дугаарыг 8 оронтой оруулна уу.");
    setBusy(true);
    setError("");
    try {
      const entered = { name: name.trim(), phone: normalizePhone(phone) };
      const saved = await api<{ id: string }>("/api/erp/patients", "POST", entered);
      choose({ ...entered, ...saved } as unknown as Entity);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Native validation still blocks a submit while nobody is chosen.
  const guard = (
    <input
      className="pp-required"
      tabIndex={-1}
      aria-hidden="true"
      required={required}
      value={value}
      onChange={() => {}}
    />
  );

  if (value)
    return (
      <div className="pp pp-chosen">
        {guard}
        <span className="pp-avatar" aria-hidden="true">
          <UserRound size={18} />
        </span>
        <div>
          <strong>{patient?.name || (loaded.error ? "Сонгосон өвчтөн" : "Ачаалж байна…")}</strong>
          <small>{patient?.phone || loaded.error}</small>
          {patient?.allergies && (
            <small className="pp-alert">
              <AlertTriangle size={13} aria-hidden="true" /> Харшил: {patient.allergies}
            </small>
          )}
        </div>
        <button type="button" id={id} className="pp-change" onClick={clear}>
          Солих
        </button>
      </div>
    );

  if (creating)
    return (
      <div className="pp pp-create" role="group" aria-label="Шинэ өвчтөн">
        {guard}
        <div className="pp-create-head">
          <strong>Шинэ өвчтөн</strong>
          <button type="button" aria-label="Хайлт руу буцах" onClick={() => setCreating(false)}>
            <X size={18} />
          </button>
        </div>
        <label>
          Овог нэр
          <input
            autoFocus={!name}
            value={name}
            maxLength={200}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Утас
          <input
            autoFocus={Boolean(name)}
            type="tel"
            inputMode="numeric"
            value={phone}
            maxLength={12}
            autoComplete="off"
            placeholder="99112233"
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              void create();
            }}
          />
        </label>
        {error && (
          <p className="pp-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="erp-primary" disabled={busy} onClick={create}>
          {busy ? "Бүртгэж байна…" : "Бүртгээд сонгох"}
        </button>
        <small>Төрсөн огноо, хаяг зэргийг дараа нь картаас нөхөж болно.</small>
      </div>
    );

  const showList = query.length >= 2 && settled && !results.error;
  return (
    <div className={`pp pp-search ${invalid ? "is-invalid" : ""}`}>
      {guard}
      <div className="pp-input">
        <Search size={18} aria-hidden="true" />
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showList && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && items[active] ? `${listId}-${active}` : undefined}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Нэр эсвэл утас"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((n) => Math.max(0, Math.min(items.length - 1, n + (e.key === "ArrowDown" ? 1 : -1))));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (showList && items[active]) choose(items[active]);
            }
          }}
        />
        {search && (
          <button type="button" aria-label="Хайлт цэвэрлэх" onClick={() => setSearch("")}>
            <X size={16} />
          </button>
        )}
      </div>
      <ul id={listId} role="listbox" aria-label="Олдсон өвчтөн" hidden={!showList || !items.length}>
        {showList &&
          items.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onClick={() => choose(p)}
              onPointerMove={() => setActive(i)}
            >
              <strong>{p.name}</strong>
              <span>{p.phone}</span>
            </li>
          ))}
      </ul>
      {results.error && query.length >= 2 ? (
        <p className="pp-error" role="alert">
          {results.error}{" "}
          <button type="button" onClick={results.retry}>
            Дахин хайх
          </button>
        </p>
      ) : (
        search.trim().length >= 2 && (
          <p className="pp-status" role="status">
            {!settled ? "Хайж байна…" : items.length ? "" : `«${query}» олдсонгүй.`}
          </p>
        )
      )}
      {allowCreate && (
        <button type="button" className="pp-new" onClick={startCreate}>
          <UserPlus size={17} aria-hidden="true" /> Шинэ өвчтөн
        </button>
      )}
    </div>
  );
}
