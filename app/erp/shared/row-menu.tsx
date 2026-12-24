"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import "./row-menu.css";

/** «⋯» menu for a row's less frequent actions; closes on choice, Escape or outside tap. */
export default function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  return (
    <details
      ref={ref}
      className="row-menu"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !ref.current?.open) return;
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }}
    >
      <summary aria-label={`${label} — бусад үйлдэл`} title="Бусад үйлдэл">
        <Ellipsis size={20} aria-hidden="true" />
      </summary>
      <div
        onClick={() => {
          if (ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
