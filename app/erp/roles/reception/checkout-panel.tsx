"use client";
import { useState } from "react";
import { ArrowLeft, CheckCircle, Minus, Plus, X } from "lucide-react";
import { api, Feedback, LoadingSkeleton, useResource, type Entity } from "../../ui";
import { clinicTimestamp, money, today } from "@/lib/domain";
import { serviceLabel } from "@/lib/booking-rules";
import { CheckoutForm } from "./checkout-form";
import { Receipt } from "./receipt";
import ServicePicker from "./service-picker";
import type { Invoice, Options } from "./reception-types";
import "./pos.css";

/** What the cashier is settling: a visit, an existing invoice, or a walk-up. */
export type PosTarget = {
  patientId: string;
  invoiceId?: string;
  visit?: { id: string; date: string; startTime: string; doctorName: string; service: { id: string; name: string } | null };
};
type Line = {
  key: string;
  /** Set when the line is already stored on the draft invoice. */
  itemId?: string;
  serviceId: string;
  treatmentId?: string;
  description: string;
  price: number;
  quantity: number;
};
type Unbilled = Entity & { amount: number; serviceId: string };

const toLines = (invoice: Invoice): Line[] =>
  invoice.items.map((i) => ({
    key: i.id,
    itemId: i.id,
    serviceId: i.serviceId,
    treatmentId: i.treatmentId || undefined,
    description: i.description,
    price: i.unitPrice,
    quantity: i.quantity,
  }));
const treatmentLine = (t: Unbilled): Line => ({
  key: `t-${t.id}`,
  serviceId: t.serviceId,
  treatmentId: t.id,
  description: t.service?.name || "Эмчилгээ",
  price: t.amount,
  quantity: 1,
});

export function CheckoutPanel(props: {
  target: PosTarget;
  options: Options;
  onBack: () => void;
  onChanged: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { target, onBack } = props;
  const patient = useResource<Entity>(`/api/erp/patients/${target.patientId}`);
  const invoice = useResource<Invoice>(
    target.invoiceId ? `/api/reception/invoice?id=${encodeURIComponent(target.invoiceId)}` : null,
  );
  const unbilled = useResource<{ items: Unbilled[] }>(`/api/reception/unbilled?patientId=${target.patientId}`);
  const [settled, setSettled] = useState<{ receiptId?: string; message: string } | null>(null);
  const error = patient.error || invoice.error || unbilled.error;
  // The form copies this data once, so wait for the fresh copy, not the cache.
  const ready = patient.data && unbilled.data && (!target.invoiceId || invoice.data) && !unbilled.isValidating && !invoice.isValidating;
  return (
    <section className="reception-panel co" aria-label="Төлбөр тооцоо">
      <header className="co-head">
        <button type="button" className="co-icon co-back" aria-label="Жагсаалт руу буцах" onClick={onBack}>
          <ArrowLeft size={20} />
        </button>
        <div>
          <h2>{patient.data?.name || "…"}</h2>
          <p>
            {patient.data?.phone}
            {target.visit && ` · ${target.visit.date === today() ? "Өнөөдөр" : target.visit.date} ${target.visit.startTime} · ${target.visit.doctorName}`}
          </p>
        </div>
      </header>
      {settled ? (
        <>
          <p role="status" className="reception-success co-done">
            <CheckCircle size={18} aria-hidden="true" /> {settled.message}
          </p>
          {settled.receiptId && <Receipt id={settled.receiptId} />}
          <button type="button" className="erp-primary" onClick={onBack}>
            Дараагийн өвчтөн
          </button>
        </>
      ) : error ? (
        <Feedback
          retry={() => {
            patient.retry();
            unbilled.retry();
            if (target.invoiceId) invoice.retry();
          }}
        >
          {error}
        </Feedback>
      ) : !ready ? (
        <LoadingSkeleton />
      ) : (
        <Checkout {...props} invoice={invoice.data} unbilled={unbilled.data!.items} onSettled={setSettled} />
      )}
    </section>
  );
}

function Checkout({
  target,
  options,
  invoice,
  unbilled,
  onChanged,
  onBusyChange,
  onSettled,
}: {
  target: PosTarget;
  options: Options;
  invoice?: Invoice;
  unbilled: Unbilled[];
  onChanged: () => void;
  onBusyChange: (busy: boolean) => void;
  onSettled: (result: { receiptId?: string; message: string }) => void;
}) {
  // The invoice as last stored from this panel. After a failed step the next
  // try continues from here instead of creating a second invoice.
  const [stored, setStored] = useState(invoice);
  const finalized = stored?.status === "FINALIZED";
  const [lines, setLines] = useState<Line[]>(() => {
    if (invoice?.items.length) return toLines(invoice);
    // The doctor's records for this visit come first, then the booked service.
    const done = target.visit ? unbilled.filter((t) => t.date === target.visit!.date) : [];
    if (done.length) return done.map(treatmentLine);
    const booked = options.services.find((s) => s.id === target.visit?.service?.id);
    return booked
      ? [{ key: `s-${booked.id}`, serviceId: booked.id, description: booked.name!, price: booked.price || 0, quantity: 1 }]
      : [];
  });
  const [discount, setDiscount] = useState(invoice?.discount ? String(invoice.discount) : "");
  const [dueDate, setDueDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const discountValue = Math.floor(Number(discount)) || 0;
  const discountInvalid = discountValue < 0 || discountValue > subtotal;
  const balance = finalized ? stored.balance : Math.max(0, subtotal - discountValue);
  const rest = unbilled.filter((t) => !lines.some((l) => l.treatmentId === t.id));
  const paid = invoice?.paid || 0;

  const add = (service: Entity, quantity: number) =>
    setLines((current) => {
      const same = current.find((l) => l.serviceId === service.id && !l.treatmentId);
      return same
        ? current.map((l) => (l === same ? { ...l, quantity: Math.min(100, l.quantity + quantity) } : l))
        : [...current, { key: `s-${service.id}`, serviceId: service.id, description: service.name!, price: service.price || 0, quantity }];
    });
  const working = (value: boolean) => {
    setBusy(value);
    onBusyChange(value);
  };
  const payload = (list: Line[]) =>
    list.map((l) => ({ serviceId: l.serviceId, quantity: l.quantity, ...(l.treatmentId ? { treatmentId: l.treatmentId } : {}) }));
  const load = async (id: string) => {
    const fresh = await api<Invoice>(`/api/reception/invoice?id=${encodeURIComponent(id)}`);
    setStored(fresh);
    if (fresh.status === "DRAFT") setLines(toLines(fresh));
    return fresh;
  };

  /** Stores the services and finalizes; returns the invoice id to collect on. */
  async function prepare(): Promise<string> {
    if (finalized) return stored.id;
    if (!lines.length) throw new Error("Үйлчилгээ нэмнэ үү.");
    if (discountInvalid) throw new Error("Хөнгөлөлт нийт дүнгээс их байж болохгүй.");
    let id = stored?.id;
    if (!stored) {
      const created = await api<{ id: string }>("/api/reception/invoice-create", "POST", {
        patientId: target.patientId,
        ...(target.visit ? { appointmentId: target.visit.id } : {}),
        dueDate,
        items: payload(lines),
      });
      id = created.id;
      await load(id);
    } else {
      const kept = (item: Invoice["items"][number]) =>
        lines.some((l) => l.itemId === item.id && l.quantity === item.quantity);
      const removed = stored.items.filter((i) => !kept(i));
      const added = lines.filter((l) => !stored.items.some((i) => i.id === l.itemId && i.quantity === l.quantity));
      try {
        for (const item of removed)
          await api("/api/reception/invoice-remove-item", "POST", { id: stored.id, itemId: item.id });
        if (added.length) await api("/api/reception/invoice-add-items", "POST", { id: stored.id, items: payload(added) });
      } finally {
        if (removed.length || added.length) await load(stored.id);
      }
    }
    await api("/api/reception/invoice-finalize", "POST", { id, discount: discountValue });
    await load(id!);
    onChanged();
    return id!;
  }
  async function payLater() {
    working(true);
    setError("");
    try {
      await prepare();
      onSettled({ message: balance ? `${money(balance)} авлагад бүртгэгдлээ.` : "Төлбөргүй дууслаа." });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      working(false);
    }
  }

  return (
    <>
      <fieldset className="co-services" disabled={busy}>
        <legend>Үйлчилгээ</legend>
        {lines.length ? (
          <ul className="co-lines">
            {lines.map((l) => (
              <li key={l.key}>
                <div>
                  <strong>{l.description}</strong>
                  <small>
                    {[l.treatmentId && "Эмчийн бүртгэсэн", l.quantity > 1 && `${money(l.price)} × ${l.quantity}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                {!finalized && !l.treatmentId && (
                  <span className="co-qty">
                    <button
                      type="button"
                      aria-label={`${l.description} тоо хасах`}
                      disabled={l.quantity <= 1}
                      onClick={() => setLines(lines.map((x) => (x === l ? { ...x, quantity: x.quantity - 1 } : x)))}
                    >
                      <Minus size={16} />
                    </button>
                    <span>{l.quantity}</span>
                    <button
                      type="button"
                      aria-label={`${l.description} тоо нэмэх`}
                      disabled={l.quantity >= 100}
                      onClick={() => setLines(lines.map((x) => (x === l ? { ...x, quantity: x.quantity + 1 } : x)))}
                    >
                      <Plus size={16} />
                    </button>
                  </span>
                )}
                <b>{money(l.price * l.quantity)}</b>
                {!finalized && (
                  <button type="button" className="co-icon" aria-label={`${l.description} хасах`} onClick={() => setLines(lines.filter((x) => x !== l))}>
                    <X size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="co-hint">Хийгдсэн үйлчилгээгээ доороос нэмнэ үү.</p>
        )}
        {!finalized && (
          <>
            {rest.length > 0 && (
              <div className="co-rest">
                <span>Нэхэмжлээгүй эмчилгээ</span>
                {rest.map((t) => (
                  <button key={t.id} type="button" className="service-chip" onClick={() => setLines([...lines, treatmentLine(t)])}>
                    <Plus size={14} aria-hidden="true" /> {t.date} · {serviceLabel(t.service)} · {money(t.amount)}
                  </button>
                ))}
              </div>
            )}
            <ServicePicker services={options.services} onAdd={add} disabled={busy} />
          </>
        )}
      </fieldset>

      <dl className="co-totals">
        {!finalized && lines.length > 0 && (
          <div>
            <dt>
              <label htmlFor="co-discount">Хөнгөлөлт (₮)</label>
            </dt>
            <dd>
              <input
                id="co-discount"
                type="number"
                inputMode="numeric"
                min={0}
                max={subtotal}
                placeholder="0"
                value={discount}
                disabled={busy}
                aria-invalid={discountInvalid}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </dd>
          </div>
        )}
        {finalized && discountValue > 0 && (
          <div>
            <dt>Хөнгөлөлт</dt>
            <dd>−{money(discountValue)}</dd>
          </div>
        )}
        {paid > 0 && (
          <div>
            <dt>Өмнө төлсөн</dt>
            <dd>{money(paid)}</dd>
          </div>
        )}
        <div className="co-total">
          <dt>Төлөх</dt>
          <dd>{money(balance)}</dd>
        </div>
      </dl>
      {discountInvalid && <Feedback>Хөнгөлөлт нийт дүнгээс их байж болохгүй.</Feedback>}
      {error && <Feedback>{error}</Feedback>}

      {balance > 0 && !discountInvalid && (
        <CheckoutForm
          balance={balance}
          prepare={prepare}
          disabled={busy}
          onBusyChange={working}
          onSaved={(payments) => {
            onSettled({ receiptId: payments[0].id, message: "Төлбөр бүртгэгдлээ." });
            onChanged();
          }}
        />
      )}
      {!finalized && lines.length > 0 && balance === 0 && !discountInvalid && (
        <button type="button" className="erp-primary" disabled={busy} onClick={payLater}>
          Төлбөргүй дуусгах
        </button>
      )}
      {!finalized && balance > 0 && !discountInvalid && (
        <details className="co-later">
          <summary>Одоо төлөхгүй, авлагад үлдээх</summary>
          <div>
            {!stored && (
              <label>
                Төлөх хугацаа
                <input type="date" min={today()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </label>
            )}
            <button type="button" className="erp-secondary" disabled={busy || dueDate < today()} onClick={payLater}>
              Авлагад бүртгэх
            </button>
          </div>
        </details>
      )}
      {finalized && invoice && <p className="co-hint">Нэхэмжлэх үүсгэсэн: {clinicTimestamp(invoice.createdAt)}</p>}
    </>
  );
}
