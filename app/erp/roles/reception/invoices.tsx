"use client";
import { Feedback, LoadingSkeleton, useResource } from "../../ui";
import { ExportDocument } from "../../shared/export-document";
import { clinicTimestamp, methodNames, money } from "@/lib/domain";
import { Table } from "./reception-common";
import { type Invoice } from "./reception-types";

export function InvoiceDetail({
  id,
  version,
  onPay,
}: {
  id: string;
  version: number;
  /** Continues at the POS (services, discount and payment are entered there). */
  onPay?: (id: string) => void;
}) {
  const request = useResource<Invoice>(
    `/api/reception/invoice?id=${encodeURIComponent(id)}`,
    version,
  );
  if (request.error)
    return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;
  const i = request.data;
  const subtotal = i.items.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );
  const shownDiscount = i.discount || 0;
  // Finalized invoices store the net total (subtotal − discount) server-side.
  const total = i.status === "DRAFT" ? subtotal - shownDiscount : i.total;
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
        <Table headers={["Үйлчилгээ", "Тоо", "Нэгж үнэ", "Дүн"]}>
          {i.items.map((line) => (
            <tr key={line.id}>
              <td>{line.description}</td>
              <td>{line.quantity}</td>
              <td>{money(line.unitPrice)}</td>
              <td>{money(line.quantity * line.unitPrice)}</td>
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
      {onPay && (i.status === "DRAFT" || i.balance > 0) && (
        <button type="button" className="erp-primary reception-no-print invoice-pay" onClick={() => onPay(i.id)}>
          {i.status === "DRAFT" ? "POS дээр үргэлжлүүлэх" : `Төлбөр авах · ${money(i.balance)}`}
        </button>
      )}
    </>
  );
}
