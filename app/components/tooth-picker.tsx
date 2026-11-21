"use client";
import { adultRows, babyRows } from "./dentition";
import { useState } from "react";
export default function ToothPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [primary, setPrimary] = useState(Number(value) >= 51);
  const [top, bottom] = primary ? babyRows : adultRows;
  return (
    <div
      className="fdi-picker"
      role="group"
      aria-label="Шүдний FDI зураг · хажуу тийш гүйлгэх"
      tabIndex={0}
    >
      <div className="fdi-controls">
        <button
          type="button"
          className={!primary ? "selected" : ""}
          onClick={() => setPrimary(false)}
        >
          Байнгын шүд
        </button>
        <button
          type="button"
          className={primary ? "selected" : ""}
          onClick={() => setPrimary(true)}
        >
          Сүүн шүд
        </button>
        <button type="button" onClick={() => onChange("")}>
          Сонголт арилгах
        </button>
      </div>
      <div className="fdi-orientation">
        <span>Өвчтөний баруун</span>
        <span>Өвчтөний зүүн</span>
      </div>
      {[top, bottom].map((row, index) => (
        <div key={index} className={`fdi-arch ${index ? "lower" : "upper"}`}>
          {row.map((n, i) => (
            <button
              type="button"
              key={n}
              aria-label={`Шүд ${n}`}
              aria-pressed={value === String(n)}
              className={value === String(n) ? "selected" : ""}
              onClick={() => onChange(String(n))}
              style={{
                marginTop: index
                  ? 0
                  : Math.round(Math.abs(i - (row.length - 1) / 2) * 2),
                marginBottom: index
                  ? Math.round(Math.abs(i - (row.length - 1) / 2) * 2)
                  : 0,
              }}
            >
              <svg viewBox="0 0 50 50" aria-hidden="true" style={{ width: 34, height: 34 }}>
                <polygon points="0,0 50,0 36,14 14,14" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                <polygon points="14,36 36,36 50,50 0,50" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                <polygon points="0,0 14,14 14,36 0,50" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                <polygon points="50,0 50,50 36,36 36,14" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                <rect x="14" y="14" width="22" height="22" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
              </svg>
              <span>{n}</span>
            </button>
          ))}
        </div>
      ))}
      <p aria-live="polite">
        {value
          ? `Сонгосон шүд: ${value}`
          : "Эмчилсэн шүдээ зураг дээр дарж сонгоно уу."}
      </p>
    </div>
  );
}
