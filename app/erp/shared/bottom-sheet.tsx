"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import "./mobile-kit.css";

/**
 * Mobile-first sheet that slides up from the bottom (centered dialog on
 * desktop). Native <dialog>: focus is trapped, Escape closes, focus returns
 * to the opener. Drag-to-close is optional; the close button always works.
 */
export default function BottomSheet({
  open,
  title,
  onClose,
  children,
  footer,
  size = "auto",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Sticky actions at the bottom (thumb zone). */
  footer?: ReactNode;
  /** "full" opens edge-to-edge for long forms. */
  size?: "auto" | "full";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const opener = useRef<HTMLElement | null>(null);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      opener.current?.focus({ preventScroll: true });
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`bottom-sheet bottom-sheet-${size}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Tap on the backdrop (outside the panel) closes.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bottom-sheet-panel"
        onTouchStart={(e) => (startY.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          const from = startY.current;
          startY.current = null;
          if (from !== null && e.changedTouches[0].clientY - from > 90 && size !== "full") onClose();
        }}
      >
        <span className="bottom-sheet-handle" aria-hidden="true" />
        <header className="bottom-sheet-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="bottom-sheet-close" aria-label="Хаах" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="bottom-sheet-body">{open && children}</div>
        {footer && <div className="bottom-sheet-footer">{footer}</div>}
      </div>
    </dialog>
  );
}
