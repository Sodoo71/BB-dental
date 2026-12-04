"use client";
import { serviceLabel } from "@/lib/booking-rules";
import { useState } from "react";
import Link from "next/link";
import { Badge, Empty, Feedback, LoadingSkeleton, useResource, type Entity } from "../../ui";
import { methodNames, money } from "@/lib/domain";
import { Table } from "./reception-common";
import { type Invoice } from "./reception-types";
export function PatientProfile({
  id,
  version,
  onInvoice,
}: {
  id: string;
  version: number;
  onInvoice: (id: string) => void;
}) {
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
  const tabs = [
    ["basic", "Үндсэн мэдээлэл"],
    ["appointments", "Цаг захиалгын түүх"],
    ["payments", "Төлбөрийн түүх"],
    ["invoices", "Нэхэмжлэх"],
    ["outstanding", "Төлөгдөөгүй төлбөр"],
  ];
  return (
    <div className="reception-profile">
      <h2>{p.name}</h2>
      <p>
        {p.phone} · ID: <span className="reception-id">{p.id}</span>
      </p>
      {p.allergies && (
        <p role="note" className="reception-alert">
          Харшил: {p.allergies}
        </p>
      )}
      <nav
        className="profile-sections"
        aria-label="Өвчтөний мэдээллийн хэсгүүд"
      >
        {tabs.map(([key, label]) => (
          <button
            className="erp-secondary"
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      <section aria-label={tabs.find((t) => t[0] === tab)?.[1]}>
        {tab === "basic" && (
          <dl className="checkout-summary">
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
                <dd>{value || "Бүртгэлгүй"}</dd>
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
