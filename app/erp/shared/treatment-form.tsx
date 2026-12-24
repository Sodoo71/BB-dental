"use client";
import { api, EntityForm, type Entity } from "../ui";
import { fieldsFor, type Options } from "./workspace-config";

/**
 * Treatment add/edit. The form's own «Эмчилгээний бэлэн загварууд» row fills
 * diagnosis, procedure and the matching service (one templates row only).
 */
export function TreatmentFormModal({
  options,
  doctorId,
  initial,
  item,
  known = [],
  submitLabel,
  onCancel,
  onSaved,
}: {
  options: Options;
  doctorId?: string;
  initial?: Record<string, unknown>;
  item?: Entity;
  /** Fields already answered by the visit; kept in `initial` and not asked. */
  known?: string[];
  submitLabel?: string;
  onCancel: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const start = { ...initial, ...((item as Record<string, unknown>) || {}) };
  return (
    <EntityForm
      fields={fieldsFor("treatments", options, doctorId).filter((f) => !known.includes(f.key))}
      initial={start}
      onCancel={onCancel}
      submitLabel={submitLabel}
      onSubmit={async (values) => {
        const payload = { ...start, ...values };
        if (payload.tooth === "") payload.tooth = null;
        await api(`/api/erp/treatments${item ? `/${item.id}` : ""}`, item ? "PATCH" : "POST", payload);
        await onSaved();
      }}
    />
  );
}
