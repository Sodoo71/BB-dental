"use client";
import { useMemo, useRef, useState } from "react";
import { Check, Clock, Search, X } from "lucide-react";
import { displayCategoryName } from "@/lib/service-categories";
import { money } from "@/lib/domain";
import type { Entity } from "../ui";
import "./service-picker.css";

const RECENT_KEY = "bb-recent-services";
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const rememberRecent = (id: string) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 6)));
  } catch {
    // Private mode: recents are a convenience only.
  }
};
const fold = (s: string) => s.toLocaleLowerCase("mn").replace(/\s+/g, " ").trim();
// Mongolian drops vowels when words inflect (суваг → сувгийн, шүд → шүдний),
// so a query word also matches a name word with the same consonant start.
const skeleton = (w: string) => w.replace(/[аэиоуөүеёюяыйьъaeiouy]/g, "");
function matchesQuery(haystack: string, query: string) {
  const text = fold(haystack);
  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return fold(query)
    .split(" ")
    .filter(Boolean)
    .every((token) => {
      if (text.includes(token)) return true;
      const core = skeleton(token);
      return core.length >= 2 && words.some((w) => skeleton(w).startsWith(core));
    });
}

/**
 * Service chooser for doctors: type to filter, category chips, recently used
 * first, and each row shows price/duration so same-named services differ.
 * Once chosen it collapses to one line with «Солих».
 */
export function ServicePicker({
  id,
  services,
  value,
  required,
  describedBy,
  invalid,
  onChange,
}: {
  id: string;
  services: Entity[];
  value: string;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
  onChange: (service: Entity | null) => void;
}) {
  const [open, setOpen] = useState(!value);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [recent] = useState(readRecent);
  const input = useRef<HTMLInputElement>(null);
  const selected = services.find((s) => s.id === value);
  // Chosen from outside (e.g. a treatment template): collapse to the summary.
  const [prevValue, setPrevValue] = useState(value);
  if (prevValue !== value) {
    setPrevValue(value);
    if (value) setOpen(false);
  }

  const categories = useMemo(
    () => [...new Set(services.map((s) => String(s.category || "")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "mn")),
    [services],
  );
  const q = fold(query);
  const matches = services.filter(
    (s) =>
      (!category || s.category === category) &&
      (!q || matchesQuery(`${s.name} ${displayCategoryName(String(s.category || ""))}`, q)),
  );
  const recentItems = !q && !category ? recent.map((rid) => services.find((s) => s.id === rid)).filter((s): s is Entity => !!s) : [];
  // Searching: one flat list, names that start with the query first.
  const starts = (s: Entity) => {
    const first = fold(String(s.name)).split(" ")[0] || "";
    const token = q.split(" ")[0] || "";
    return first.startsWith(token) || (skeleton(token).length >= 2 && skeleton(first).startsWith(skeleton(token)));
  };
  const ranked = q ? [...matches].sort((a, b) => Number(starts(b)) - Number(starts(a))) : [];
  const groups = new Map<string, Entity[]>();
  if (q) groups.set(`Олдсон: ${matches.length}`, ranked);
  else for (const s of matches) {
    const key = String(s.category || "Бусад");
    groups.set(key, [...(groups.get(key) || []), s]);
  }
  // Same name inside one list: say what tells them apart.
  const nameCount = new Map<string, number>();
  for (const s of services) nameCount.set(fold(String(s.name)), (nameCount.get(fold(String(s.name))) || 0) + 1);

  function choose(s: Entity) {
    rememberRecent(s.id);
    onChange(s);
    setOpen(false);
    setQuery("");
  }

  if (selected && !open)
    return (
      <div className="svc-chosen" id={id} aria-describedby={describedBy}>
        <Check size={16} className="svc-chosen-icon" />
        <div>
          <strong>{selected.name}</strong>
          <small>
            {displayCategoryName(String(selected.category || ""))} · {money(Number(selected.price || 0))}
            {selected.duration ? ` · ${selected.duration} мин` : ""}
          </small>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          Солих
        </button>
      </div>
    );

  const row = (s: Entity) => (
    <li key={s.id}>
      <button type="button" className={s.id === value ? "is-selected" : ""} onClick={() => choose(s)}>
        <span className="svc-name">
          {s.name}
          {(q || (nameCount.get(fold(String(s.name))) || 0) > 1) && (
            <em>{displayCategoryName(String(s.category || ""))}</em>
          )}
        </span>
        <span className="svc-meta">
          <b>{money(Number(s.price || 0))}</b>
          {s.duration ? <small>{s.duration} мин</small> : null}
        </span>
      </button>
    </li>
  );

  return (
    <div className={`svc-picker ${invalid ? "is-invalid" : ""}`}>
      <div className="svc-search">
        <Search size={16} />
        <input
          ref={input}
          id={id}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Үйлчилгээ хайх… (жишээ: суваг, ломбо)"
          value={query}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const first = recentItems[0] && !q ? recentItems[0] : matches[0];
              if (first) choose(first);
            }
            if (e.key === "Escape" && selected) {
              e.stopPropagation();
              setOpen(false);
            }
          }}
        />
        {query && (
          <button type="button" aria-label="Хайлт цэвэрлэх" onClick={() => setQuery("")}>
            <X size={15} />
          </button>
        )}
        {selected && (
          <button type="button" className="svc-cancel" onClick={() => setOpen(false)}>
            Болих
          </button>
        )}
      </div>
      {/* Keeps native form validation: required fails while nothing is chosen. */}
      <input className="svc-required" tabIndex={-1} aria-hidden="true" required={required} value={value} onChange={() => {}} />
      {categories.length > 1 && (
        <div className="svc-chips" role="group" aria-label="Ангилал">
          <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>
            Бүгд
          </button>
          {categories.map((c) => (
            <button type="button" key={c} aria-pressed={category === c} onClick={() => setCategory(category === c ? "" : c)}>
              {displayCategoryName(c)}
            </button>
          ))}
        </div>
      )}
      <div className="svc-list" role="list">
        {recentItems.length > 0 && (
          <section>
            <h4>
              <Clock size={13} /> Сүүлд хэрэглэсэн
            </h4>
            <ul>{recentItems.map(row)}</ul>
          </section>
        )}
        {[...groups.entries()].map(([cat, items]) => (
          <section key={cat}>
            <h4>{q ? cat : displayCategoryName(cat)}</h4>
            <ul>{items.map(row)}</ul>
          </section>
        ))}
        {!matches.length && <p className="svc-empty">“{query}” — тохирох үйлчилгээ олдсонгүй.</p>}
      </div>
    </div>
  );
}
