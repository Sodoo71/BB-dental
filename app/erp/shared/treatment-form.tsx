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
  onCancel,
  onSaved,
}: {
  options: Options;
  doctorId?: string;
  initial?: Record<string, unknown>;
  item?: Entity;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const start = { ...initial, ...((item as Record<string, unknown>) || {}) };
  return (
    <EntityForm
      fields={fieldsFor("treatments", options, doctorId)}
      initial={start}
      onCancel={onCancel}
      onSubmit={async (values) => {
        const payload = { ...start, ...values };
        if (payload.tooth === "") payload.tooth = null;
        await api(`/api/erp/treatments${item ? `/${item.id}` : ""}`, item ? "PATCH" : "POST", payload);
        onSaved();
      }}
    />
  );
}
