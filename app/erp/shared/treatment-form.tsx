"use client";
import { useState } from "react";
import { api, EntityForm, type Entity } from "../ui";
import { fieldsFor, type Options } from "./workspace-config";
export const TREATMENT_PRESETS = [
  {
    name: "Цоорлын ломбо",
    categoryMatch: "ломбо",
    diagnosis: "K02.1 - Тугалмайн цоорол",
    procedure: "Цоорлын хөндийг цэвэрлэж, пааланг сийлж ломбо тавьсан (композит)",
    note: "Одонтограмд цоорол эмчлэгдсэнээр тэмдэглэгдэв",
  },
  {
    name: "Сувгийн эмчилгээ 1-р шат",
    categoryMatch: "суваг",
    diagnosis: "K04.0 - Пульпит",
    procedure: "Хөндийг нээж, сувгийг цэвэрлэн хэлбэржүүлж, эмийн бодис тавьсан",
    note: "Дараагийн шатанд суваг ломбодно",
  },
  {
    name: "Түүш цэвэрлэгээ & Өнгөлгөө",
    categoryMatch: "цэвэрлэгээ",
    diagnosis: "K05.0 - Буйлны цочмог үрэвсэл",
    procedure: "Хэт авианы скайлераар шүдний чулуу түүж, өнгөлгөөний пастаар сойздон цэвэрлэсэн",
    note: "Амны хөндийн эрүүл ахуйн зөвлөгөө өгсөн",
  },
  {
    name: "Шүд авалт",
    categoryMatch: "авалт",
    diagnosis: "K04.7 - Цочмог буглаагүй оройн периодонтит",
    procedure: "Мэдээ алдуулалтын дор шүдийг гэмтээлгүй авч, хөндийг цэвэрлэн хөвөн тавьсан",
    note: "2 цаг юм идэж уухгүй байх зааварчилгаа өгөв",
  },
];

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
  const [formKey, setFormKey] = useState(0);
  const [currentInitial, setCurrentInitial] = useState<Record<string, unknown>>(() => ({
    ...initial,
    ...((item as Record<string, unknown>) || {}),
  }));

  const applyPreset = (preset: (typeof TREATMENT_PRESETS)[0]) => {
    const matchingService =
      options.services.find(
        (s) =>
          (s.name && s.name.toLowerCase().includes(preset.categoryMatch)) ||
          (s.category && s.category.toLowerCase().includes(preset.categoryMatch)),
      ) || options.services[0];

    setCurrentInitial((prev) => ({
      ...prev,
      ...(matchingService
        ? { serviceId: matchingService.id, amount: matchingService.price }
        : {}),
      diagnosis: preset.diagnosis,
      procedure: preset.procedure,
      note: preset.note,
    }));
    setFormKey((k) => k + 1);
  };

  return (
    <div className="treatment-modal-flow">
      <div
        className="treatment-presets-bar"
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16,
          padding: 10,
          background: "var(--soft-surface, #f8fafc)",
          borderRadius: 12,
          border: "1px solid var(--line, #e2e8f0)",
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "var(--muted, #64748b)",
            alignSelf: "center",
          }}
        >
          Түргэн загварууд:
        </span>
        {TREATMENT_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            className="erp-secondary"
            style={{ fontSize: 12, padding: "4px 9px", cursor: "pointer" }}
            onClick={() => applyPreset(p)}
          >
            ⚡ {p.name}
          </button>
        ))}
      </div>
      <EntityForm
        key={formKey}
        fields={fieldsFor("treatments", options, doctorId)}
        initial={currentInitial}
        onCancel={onCancel}
        onSubmit={async (values) => {
          const payload = { ...currentInitial, ...values };
          if (payload.tooth === "") payload.tooth = null;
          await api(
            `/api/erp/treatments${item ? `/${item.id}` : ""}`,
            item ? "PATCH" : "POST",
            payload,
          );
          onSaved();
        }}
      />
    </div>
  );
}
