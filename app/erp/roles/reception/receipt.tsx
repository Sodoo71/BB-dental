"use client";
import { ExportDocument } from "../../shared/export-document";
import { Feedback, LoadingSkeleton, useResource } from "../../ui";
import { clinicTimestamp, money } from "@/lib/domain";

export type Settlement = {
  id: string;
  amount: number;
  methodName: string;
  reference: string;
  voidedAt?: string;
};
type ReceiptData = {
  number: string;
  createdAt: string;
  patient: { name: string; phone: string };
  invoiceNumber: string;
  invoiceTotal: number;
  cashier: string;
  payments: Settlement[];
  total: number;
  balance: number;
  balanceAtPayment: boolean;
};
export function Receipt({ id }: { id: string }) {
  const request = useResource<ReceiptData>(`/api/reception/receipt?id=${id}`);
  if (request.error)
    return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;
  const r = request.data;
  return (
    <section className="checkout-receipt" aria-label="Төлбөрийн баримт">
      <ExportDocument
        title="Төлбөрийн баримт"
        period={`Гүйлгээний огноо: ${clinicTimestamp(r.createdAt)}`}
        reference={r.number}
      >
        <dl className="checkout-summary">
          <div>
            <dt>Баримтын дугаар</dt>
            <dd className="reception-id">{r.number}</dd>
          </div>
          <div>
            <dt>Огноо, цаг</dt>
            <dd>{clinicTimestamp(r.createdAt)}</dd>
          </div>
          <div>
            <dt>Өвчтөн</dt>
            <dd>
              {r.patient.name} · {r.patient.phone}
            </dd>
          </div>
          <div>
            <dt>Нэхэмжлэх</dt>
            <dd className="reception-id">{r.invoiceNumber}</dd>
          </div>
          <div>
            <dt>Нэхэмжлэхийн дүн</dt>
            <dd>{money(r.invoiceTotal)}</dd>
          </div>
        </dl>
        <ul className="receipt-payments">
          {r.payments.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{p.methodName}</strong>
                <span>{money(p.amount)}</span>
              </div>
              {p.reference && <small>Гүйлгээний дугаар: {p.reference}</small>}
              {p.voidedAt && <strong>Хүчингүй болсон гүйлгээ</strong>}
            </li>
          ))}
        </ul>
        <dl className="checkout-summary">
          <div>
            <dt>Энэ удаа төлсөн</dt>
            <dd>
              <strong>{money(r.total)}</strong>
            </dd>
          </div>
          <div>
            <dt>
              {r.balanceAtPayment
                ? "Төлөлтийн дараах үлдэгдэл"
                : "Одоогийн үлдэгдэл"}
            </dt>
            <dd>{money(r.balance)}</dd>
          </div>
          <div>
            <dt>Кассчин</dt>
            <dd>{r.cashier}</dd>
          </div>
        </dl>
        <small>Дотоод төлбөрийн баримт.</small>
      </ExportDocument>
    </section>
  );
}
