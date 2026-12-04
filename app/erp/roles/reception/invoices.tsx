"use client";
import { serviceLabel } from "@/lib/booking-rules";
import { useState } from "react";
import { api, EntityForm, Feedback, LoadingSkeleton, useResource, useModalGuard, type Entity } from "../../ui";
import ServicePicker from "./service-picker";
import { CheckoutForm, Receipt } from "./reception-pos";
import { ExportDocument } from "../../shared/export-document";
import { clinicTimestamp, methodNames, money, today } from "@/lib/domain";
import { Table } from "./reception-common";
import { type Invoice, type Options } from "./reception-types";
export function InvoiceForm({
  options,
  initial,
  onCancel,
  onSaved,
}: {
  options: Options;
  initial?: Record<string, unknown>;
  onCancel: () => void;
  onSaved: (invoice: Invoice) => void;
}) {
  const [patientId, setPatientId] = useState(String(initial?.patientId || ""));
  const [items, setItems] = useState<
    {
      serviceId: string;
      treatmentId?: string;
      quantity: number;
      description: string;
      price: number;
    }[]
  >([]);
  const unbilled = useResource<{ items: (Entity & { amount: number })[] }>(
    patientId ? `/api/reception/unbilled?patientId=${patientId}` : null,
  );
  return (
    <>
      <p>
        Үйлчилгээний батлагдсан үнэ эсвэл эмчийн бүртгэсэн эмчилгээний дүнгээр
        нэхэмжилнэ.
      </p>
      {!patientId && (
        <EntityForm
          fields={[
            {
              key: "patientId",
              label: "Өвчтөн",
              type: "patient",
              required: true,
            },
          ]}
          onCancel={onCancel}
          submitLabel="Сонгох"
          onSubmit={async (v) => setPatientId(String(v.patientId))}
        />
      )}
      {patientId && (
        <>
          {unbilled.error && (
            <Feedback retry={unbilled.retry}>{unbilled.error}</Feedback>
          )}
          <h3>Нэхэмжлээгүй эмчилгээ</h3>
          {unbilled.loading ? (
            <LoadingSkeleton />
          ) : unbilled.data?.items.length ? (
            unbilled.data.items.map((t) => (
              <p key={t.id}>
                {t.date} · {serviceLabel(t.service)} · {t.doctor?.name} ·{" "}
                {money(t.amount)}{" "}
                <button
                  className="erp-secondary"
                  disabled={items.some((i) => i.treatmentId === t.id)}
                  onClick={() =>
                    setItems([
                      ...items,
                      {
                        serviceId: t.serviceId!,
                        treatmentId: t.id,
                        quantity: 1,
                        description: t.service!.name!,
                        price: t.amount,
                      },
                    ])
                  }
                >
                  Нэмэх
                </button>
              </p>
            ))
          ) : (
            <p>Нэхэмжлээгүй эмчилгээ байхгүй.</p>
          )}
          <h3>Хийгдсэн үйлчилгээ нэмэх</h3>
          <ServicePicker
            services={options.services}
            onAdd={(s, quantity) =>
              setItems((current) => {
                const existing = current.findIndex(
                  (i) => i.serviceId === s.id && !i.treatmentId,
                );
                if (existing >= 0)
                  return current.map((i, n) =>
                    n === existing
                      ? { ...i, quantity: Math.min(100, i.quantity + quantity) }
                      : i,
                  );
                return [
                  ...current,
                  {
                    serviceId: s.id!,
                    quantity,
                    description: s.name!,
                    price: s.price!,
                  },
                ];
              })
            }
          />
          <Table headers={["Үйлчилгээ", "Тоо", "Дүн", ""]}>
            {items.map((i, index) => (
              <tr key={index}>
                <td>{i.description}</td>
                <td>{i.quantity}</td>
                <td>{money(i.price * i.quantity)}</td>
                <td>
                  <button
                    className="erp-secondary"
                    onClick={() =>
                      setItems(items.filter((_, n) => n !== index))
                    }
                  >
                    Хасах
                  </button>
                </td>
              </tr>
            ))}
          </Table>
          <p>
            Нийлбэр:{" "}
            <strong>
              {money(items.reduce((s, i) => s + i.price * i.quantity, 0))}
            </strong>
          </p>
          <EntityForm
            fields={[
              {
                key: "dueDate",
                label: "Төлөх хугацаа",
                type: "date",
                required: true,
                default: today(),
              },
            ]}
            onCancel={onCancel}
            submitLabel="Ноорог үүсгэх"
            onSubmit={async (v) => {
              if (!items.length) throw new Error("Үйлчилгээ нэмнэ үү.");
              const i = await api<Invoice>(
                "/api/reception/invoice-create",
                "POST",
                {
                  ...v,
                  patientId,
                  appointmentId: initial?.appointmentId,
                  items: items.map(({ serviceId, treatmentId, quantity }) => ({
                    serviceId,
                    treatmentId,
                    quantity,
                  })),
                },
              );
              onSaved(i);
            }}
          />
        </>
      )}
    </>
  );
}

export function InvoiceDetail({
  id,
  version,
  onSaved,
}: {
  id: string;
  version: number;
  onSaved: () => void;
}) {
  const request = useResource<Invoice>(
    `/api/reception/invoice?id=${encodeURIComponent(id)}`,
    version,
  );
  const [receiptId, setReceiptId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [discountInput, setDiscountInput] = useState("");
  const serviceOptions = useResource<{ services: Entity[] }>(
    "/api/erp/options",
  );
  useModalGuard(busy);
  if (request.error)
    return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;
  const i = request.data;
  const subtotal = i.items.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );
  const draftDiscount = Math.max(
    0,
    Math.floor(Number(discountInput || i.discount || 0)) || 0,
  );
  const discountInvalid = draftDiscount > subtotal;
  const shownDiscount =
    i.status === "DRAFT" ? Math.min(draftDiscount, subtotal) : i.discount || 0;
  // Finalized invoices store the net total (subtotal − discount) server-side.
  const total = i.status === "DRAFT" ? subtotal - shownDiscount : i.total;
  if (receiptId)
    return (
      <>
        <p className="reception-success" role="status">
          Төлбөр амжилттай бүртгэгдлээ.
        </p>
        <Receipt id={receiptId} />
      </>
    );
  async function action(name: string, itemId?: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/reception/${name}`, "POST", {
        id,
        itemId,
        ...(name === "invoice-finalize" ? { discount: draftDiscount } : {}),
      });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <ExportDocument
        title={i.status === "DRAFT" ? "Нэхэмжлэхийн ноорог" : "Нэхэмжлэх"}
        period={`Үүсгэсэн: ${clinicTimestamp(i.createdAt)} · Төлөх хугацаа: ${i.dueDate}`}
        reference={i.number}
        printable={i.status !== "DRAFT"}
        printLabel="Нэхэмжлэх хэвлэх / PDF хадгалах"
      >
        <p className="reception-id">{i.number}</p>
        <p>
          {i.patient.name} · {i.patient.phone}
        </p>
        <p>
          {i.appointment?.doctor?.name} · {i.appointment?.date}
        </p>
        <Table headers={["Үйлчилгээ", "Тоо", "Нэгж үнэ", "Дүн", ""]}>
          {i.items.map((line) => (
            <tr key={line.id}>
              <td>{line.description}</td>
              <td>{line.quantity}</td>
              <td>{money(line.unitPrice)}</td>
              <td>{money(line.quantity * line.unitPrice)}</td>
              <td>
                {i.status === "DRAFT" && (
                  <button
                    className="erp-secondary reception-no-print"
                    disabled={busy}
                    onClick={() => action("invoice-remove-item", line.id)}
                  >
                    Хасах
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
        <p>
          Үйлчилгээний нийлбэр: {money(subtotal)} · Хөнгөлөлт:{" "}
          {money(shownDiscount)}
        </p>
        <h3>
          Нийт: {money(total)} · Төлсөн: {money(i.paid)} · Үлдэгдэл:{" "}
          {money(i.status === "DRAFT" ? total : i.balance)}
        </h3>
        {i.credit > 0 && <p>Өмнөх илүү төлөлт: {money(i.credit)}</p>}
        <p>Төлөх хугацаа: {i.dueDate}</p>
        <h3>Бүртгэгдсэн гүйлгээнүүд</h3>
        <Table headers={["ID / Огноо", "Хэлбэр", "Лавлагаа", "Дүн", "Төлөв"]}>
          {i.payments.map((p) => (
            <tr key={p.id}>
              <td>
                {p.id}
                <small>{p.date}</small>
              </td>
              <td>{p.methodName || methodNames[p.method!]}</td>
              <td>{p.reference}</td>
              <td>{money(p.amount!)}</td>
              <td>{p.voidedAt ? "Хүчингүй" : "Бүртгэгдсэн"}</td>
            </tr>
          ))}
        </Table>
        <p>Энэ баримт нь дотоод төлбөрийн бүртгэл.</p>
      </ExportDocument>
      {error && <Feedback>{error}</Feedback>}
      {i.status === "DRAFT" && serviceOptions.data && (
        <section className="reception-no-print invoice-add-services">
          <h3>Хийгдсэн үйлчилгээ нэмэх</h3>
          <ServicePicker
            services={serviceOptions.data.services}
            disabled={busy}
            onAdd={async (s, quantity) => {
              setBusy(true);
              setError("");
              try {
                await api("/api/reception/invoice-add-items", "POST", {
                  id,
                  items: [{ serviceId: s.id, quantity }],
                });
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
        </section>
      )}
      <div className="reception-actions reception-no-print">
        {i.status === "DRAFT" ? (
          <label className="reception-discount-field">
            Хөнгөлөлт (₮)
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={subtotal}
              step={1}
              value={discountInput}
              placeholder="0"
              onChange={(e) => setDiscountInput(e.target.value)}
              aria-invalid={discountInvalid}
              aria-describedby="invoice-discount-hint"
            />
            <small id="invoice-discount-hint">
              {discountInvalid
                ? "Хөнгөлөлт нийт дүнгээс их байж болохгүй."
                : "0-ээс нийт дүн хүртэл."}
            </small>
          </label>
        ) : null}
        {i.status === "DRAFT" ? (
          <button
            className="erp-primary"
            disabled={busy || !i.items.length || discountInvalid}
            onClick={() => action("invoice-finalize")}
          >
            Нэхэмжлэх баталгаажуулах
          </button>
        ) : null}
      </div>
      {i.status === "FINALIZED" && i.balance > 0 && (
        <CheckoutForm
          key={`${i.id}:${i.paid}`}
          invoice={i}
          onSaved={(payments) => {
            setReceiptId(payments[0].id);
            onSaved();
          }}
        />
      )}
    </>
  );
}
