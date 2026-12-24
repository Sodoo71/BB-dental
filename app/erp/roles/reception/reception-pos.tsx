"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, CreditCard } from "lucide-react";
import { Feedback, LoadingSkeleton, useResource } from "../../ui";
import { PatientPicker } from "../../shared/patient-picker";
import { money, today } from "@/lib/domain";
import { serviceLabel } from "@/lib/booking-rules";
import { CheckoutPanel, type PosTarget } from "./checkout-panel";
import type { Invoice, Options } from "./reception-types";
import "./pos.css";

type Visit = {
  id: string;
  date: string;
  startTime: string;
  patientId: string;
  patient: { name: string; phone: string };
  doctor: { name: string };
  service: { id: string; name: string } | null;
  invoices: { id: string }[];
};
const uuid = (v: string | null) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : "");
const visitTarget = (v: Visit): PosTarget => ({
  patientId: v.patientId,
  invoiceId: v.invoices[0]?.id,
  visit: { id: v.id, date: v.date, startTime: v.startTime, doctorName: v.doctor.name, service: v.service },
});
const invoiceTarget = (i: Invoice): PosTarget => ({ patientId: i.patientId, invoiceId: i.id });
const targetKey = (t: PosTarget) => `${t.patientId}:${t.visit?.id || ""}:${t.invoiceId || ""}`;

/**
 * One screen from «who is paying» to the receipt. Left: visits waiting for
 * payment and the chosen patient's open invoices. Right: services and payment
 * together, saved by one button. Deep links: ?patient&visit, ?invoice.
 */
export default function ReceptionPOS({
  version,
  options,
  invoiceId = "",
  onSaved,
  onBusyChange,
}: {
  version: number;
  /** Opens this invoice first (from the receivables tab or a patient card). */
  invoiceId?: string;
  options: Options;
  onSaved: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const params = useSearchParams();
  const [patientId, setPatientId] = useState(() => uuid(params.get("patient")));
  const [target, setTarget] = useState<PosTarget | null>(null);
  // Opens once from the link or a freshly chosen patient, then stays manual.
  const [opening, setOpening] = useState(() => ({
    visit: uuid(params.get("visit")),
    invoice: invoiceId || params.get("invoice") || "",
    auto: Boolean(patientId),
  }));
  const [busy, setBusy] = useState(false);

  const visits = useResource<{ items: Visit[] }>(
    `/api/reception/unbilled-visits${patientId ? `?patientId=${patientId}` : ""}`,
    version,
  );
  const invoices = useResource<{ items: Invoice[]; balance: number }>(
    patientId ? `/api/reception/invoices?patientId=${patientId}` : null,
    version,
  );
  const linked = useResource<Invoice>(
    opening.invoice ? `/api/reception/invoice?id=${encodeURIComponent(opening.invoice)}` : null,
  );
  const waiting = visits.data?.items ?? [];
  const visitDrafts = new Set(waiting.flatMap((v) => v.invoices.map((i) => i.id)));
  const open = (invoices.data?.items ?? []).filter(
    (i) => (i.status === "DRAFT" && !visitDrafts.has(i.id)) || (i.status === "FINALIZED" && i.balance > 0),
  );

  if (opening.invoice && linked.data) {
    setOpening({ visit: "", invoice: "", auto: false });
    setPatientId(linked.data.patientId);
    setTarget(invoiceTarget(linked.data));
  } else if (opening.auto && patientId && visits.data && invoices.data && !visits.isValidating && !invoices.isValidating) {
    // Open the checkout only when there is one thing it can be; an old debt
    // stays a choice next to «+ Шинэ тооцоо».
    const only = waiting.length === 1 && !open.length ? waiting[0] : undefined;
    const visit = opening.visit ? waiting.find((v) => v.id === opening.visit) : only;
    setOpening({ visit: "", invoice: "", auto: false });
    setTarget(visit ? visitTarget(visit) : waiting.length + open.length ? null : { patientId });
  }

  const working = (value: boolean) => {
    setBusy(value);
    onBusyChange(value);
  };
  function pick(id: string) {
    setPatientId(id);
    setTarget(null);
    setOpening({ visit: "", invoice: "", auto: Boolean(id) });
  }
  function back() {
    setPatientId("");
    setTarget(null);
    setOpening({ visit: "", invoice: "", auto: false });
    onSaved();
  }
  const isOpen = (t: PosTarget) => Boolean(target) && targetKey(t) === targetKey(target!);
  const error = visits.error || invoices.error || linked.error;

  return (
    <div className={`reception-pos ${target ? "has-target" : ""}`}>
      <section className="reception-panel pos-list" inert={busy} aria-label="Төлбөр хүлээж буй">
        <label htmlFor="pos-patient">Өвчтөн</label>
        <PatientPicker id="pos-patient" value={patientId} onChange={pick} allowCreate />
        {error && (
          <Feedback
            retry={() => {
              visits.retry();
              invoices.retry();
              linked.retry();
            }}
          >
            {error}
          </Feedback>
        )}
        <h2>{patientId ? "Энэ өвчтөний төлөх зүйл" : "Төлбөр хүлээж буй"}</h2>
        {visits.loading || invoices.loading ? (
          <LoadingSkeleton />
        ) : waiting.length + open.length ? (
          <ul>
            {waiting.map((v) => (
              <li key={v.id}>
                <button type="button" aria-pressed={isOpen(visitTarget(v))} onClick={() => setTarget(visitTarget(v))}>
                  <span>
                    <strong>{v.patient.name}</strong>
                    <small>
                      {v.date === today() ? v.startTime : `${v.date} ${v.startTime}`} · {v.doctor.name} · {serviceLabel(v.service)}
                    </small>
                  </span>
                  {v.invoices.length > 0 && <em>Эмчээс ирсэн</em>}
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
            {open.map((i) => (
              <li key={i.id}>
                <button type="button" aria-pressed={isOpen(invoiceTarget(i))} onClick={() => setTarget(invoiceTarget(i))}>
                  <span>
                    <strong>{i.status === "DRAFT" ? "Дуусаагүй нэхэмжлэх" : `Үлдэгдэл ${money(i.balance)}`}</strong>
                    <small>
                      {i.createdAt.slice(0, 10)}
                      {i.items.length ? ` · ${i.items.map((x) => x.description).join(", ")}` : ""}
                    </small>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="co-hint">{patientId ? "Төлөгдөөгүй зүйл алга." : "Бүх үзлэгийн төлбөр орсон. Өвчтөн хайж шинэ тооцоо нээж болно."}</p>
        )}
        {patientId && (
          <button type="button" className="erp-secondary" onClick={() => setTarget({ patientId })}>
            + Шинэ тооцоо
          </button>
        )}
      </section>
      {target ? (
        <CheckoutPanel
          key={targetKey(target)}
          target={target}
          options={options}
          onBack={back}
          onChanged={onSaved}
          onBusyChange={working}
        />
      ) : (
        <section className="reception-panel checkout-empty pos-placeholder">
          <CreditCard size={32} aria-hidden="true" />
          <p>Зүүн талаас үзлэг сонгох эсвэл өвчтөн хайж төлбөрөө авна.</p>
        </section>
      )}
    </div>
  );
}
