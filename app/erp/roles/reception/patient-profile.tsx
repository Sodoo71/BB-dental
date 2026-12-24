"use client";
import { serviceLabel } from "@/lib/booking-rules";
import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, CreditCard } from "lucide-react";
import { Badge, Empty, Feedback, LoadingSkeleton, useResource, type Entity } from "../../ui";
import { methodNames, money } from "@/lib/domain";
import { canVisitSection, useUser } from "../../shell";
import { Table } from "./reception-common";
import { type Invoice } from "./reception-types";
import { PatientHead, PatientTabs } from "../../shared/patient-parts";
export function PatientProfile({
  id,
  version,
  onInvoice,
}: {
  id: string;
  version: number;
  onInvoice: (id: string) => void;
}) {
  const user = useUser();
  const patient = useResource<Entity>(`/api/erp/patients/${id}`, version);
  const invoices = useResource<{
    items: Invoice[];
    balance: number;
    total: number;
  }>(`/api/reception/invoices?patientId=${id}`, version);
  const [tab, setTab] = useState("basic");
  if (patient.error || invoices.error)
    return <Feedback>{patient.error || invoices.error}</Feedback>;
  if (!patient.data || !invoices.data) return <LoadingSkeleton />;
  const p = patient.data;
  const tabs: [string, string][] = [
    ["basic", "Үндсэн мэдээлэл"],
    ["appointments", "Цаг захиалгын түүх"],
    ["payments", "Төлбөрийн түүх"],
    ["invoices", "Нэхэмжлэх"],
    ["outstanding", "Төлөгдөөгүй төлбөр"],
  ];
  return (
    <div className="reception-profile pcard">
      <PatientHead
        name={p.name || ""}
        meta={[p.phone, p.birthDate]}
        note={
          <>
            <span>
              ID: <span className="reception-id">{p.id}</span>
            </span>
          </>
        }
        actions={
          <>
            {canVisitSection(user, "payments") && (
              <Link className="erp-secondary" href={`/erp/payments?patient=${p.id}`}>
                <CreditCard size={16} aria-hidden="true" /> POS
              </Link>
            )}
            {canVisitSection(user, "appointments") && (
              <Link className="erp-primary" href={`/erp/appointments?new=repeat&patient=${p.id}`}>
                <CalendarPlus size={16} aria-hidden="true" /> Цаг захиалах
              </Link>
            )}
          </>
        }
      />
      {p.allergies && (
        <p role="note" className="pcard-allergy">
          <AlertTriangle size={16} aria-hidden="true" /> <strong>Харшил:</strong> {p.allergies}
        </p>
      )}
      <PatientTabs value={tab} onChange={setTab} tabs={tabs} />
      <section className="pcard-panel" aria-label={tabs.find((t) => t[0] === tab)?.[1]}>
        {tab === "basic" && (
          <dl className="pcard-info">
            {[
              ["Нэр", p.name],
              ["Утас", p.phone],
              ["Төрсөн огноо", p.birthDate],
              [
                "Хүйс",
                (
                  {
                    MALE: "Эрэгтэй",
                    FEMALE: "Эмэгтэй",
                    OTHER: "Бусад",
                  } as Record<string, string>
                )[p.gender || ""],
              ],
              ["Хаяг", p.address],
              ["Асран хамгаалагч", p.guardianName],
              ["Асран хамгаалагчийн утас", p.guardianPhone],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={value ? undefined : "is-empty"}>{value || "Бүртгэлгүй"}</dd>
              </div>
            ))}
          </dl>
        )}
        {tab === "appointments" && (
          <>
            <Table headers={["Огноо / Цаг", "Эмч / Үйлчилгээ", "Төлөв"]}>
              {p.appointments?.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.date} · {a.startTime}
                  </td>
                  <td>
                    {a.doctor?.name}
                    <small>{serviceLabel(a.service)}</small>
                  </td>
                  <td>
                    <Badge value={a.status!} />
                  </td>
                </tr>
              ))}
            </Table>
            {!p.appointments?.length && <Empty />}
          </>
        )}
        {tab === "payments" && (
          <>
            <Table headers={["Огноо", "Хэлбэр", "Дүн", "Төлөв"]}>
              {p.payments?.map((a) => (
                <tr key={a.id}>
                  <td>{a.date}</td>
                  <td>{a.methodName || methodNames[a.method!]}</td>
                  <td>{money(a.amount!)}</td>
                  <td>{a.voidedAt ? "Хүчингүй" : "Бүртгэгдсэн"}</td>
                </tr>
              ))}
            </Table>
            {!p.payments?.length && <Empty />}
          </>
        )}
        {["invoices", "outstanding"].includes(tab) && (
          <>
            <h3>Төлөгдөөгүй төлбөр: {money(invoices.data.balance)}</h3>
            <Table
              headers={["Нэхэмжлэх", "Нийт", "Төлсөн", "Үлдэгдэл", "Төлөв"]}
            >
              {invoices.data.items
                .filter(
                  (i) =>
                    tab === "invoices" ||
                    (i.status === "FINALIZED" && i.balance > 0),
                )
                .map((i) => (
                  <tr key={i.id}>
                    <td>
                      <button
                        className="reception-link"
                        onClick={() => onInvoice(i.id)}
                      >
                        {i.number}
                      </button>
                    </td>
                    <td>{money(i.total)}</td>
                    <td>{money(i.paid)}</td>
                    <td>{money(i.balance)}</td>
                    <td>
                      {i.status === "DRAFT"
                        ? "Ноорог"
                        : i.balance === 0
                          ? "Төлсөн"
                          : i.paid > 0
                            ? "Хэсэгчлэн төлсөн"
                            : "Төлөгдөөгүй"}
                    </td>
                  </tr>
                ))}
            </Table>
            {invoices.data.total > invoices.data.items.length && (
              <Link href={`/erp/receivables?q=${p.phone}`}>
                Бүх төлөгдөөгүй төлбөрийг харах
              </Link>
            )}
          </>
        )}
      </section>
    </div>
  );
}
