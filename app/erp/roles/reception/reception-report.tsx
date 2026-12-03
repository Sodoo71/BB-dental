"use client";
import { Download } from "lucide-react";
import { Badge, Feedback } from "../../ui";
import { useClinicCsv } from "../../shared/export-document";
import { clinicTimestamp, money, statusNames, today } from "@/lib/domain";
import { receptionActionNames } from "@/lib/reception-domain";
import { Table } from "./reception-common";
import { type Report } from "./reception-types";
export function ReceptionReport({
  data,
  from,
  to,
}: {
  data: Report;
  from: string;
  to: string;
}) {
  const csv = useClinicCsv();
  const metrics = [
    ["Нэхэмжилсэн дүн", "billed"],
    ["Бодитоор цуглуулсан", "collected"],
    ["Нийт авлага (одоогийн)", "outstanding"],
    ["Хүчингүй гүйлгээ", "voided"],
    ["Буцаалтын хүсэлт (гүйцэтгээгүй)", "refundRequested"],
    ["Цаг захиалга", "appointments"],
    ["Өвчтөний тоо", "patients"],
  ];
  return (
    <section className="reception-panel">
      {csv.error && <Feedback>{csv.error}</Feedback>}
      <div className="reception-actions">
        <button
          className="erp-secondary"
          disabled={csv.busy}
          onClick={() =>
            csv.download({
              name: `reception-${from}-${to}`,
              title: "Ресепшний нэгдсэн тайлан",
              period: `${from} — ${to}`,
              rows: [
                ["Үзүүлэлт", "Утга"],
                ...metrics.map(([l, k]) => [l, data.statistics[k]]),
                [],
                ["Төлбөрийн хэлбэр", "Цуглуулсан"],
                ...data.methodBreakdown.map((m) => [m.name, m.amount]),
                [],
                ["Өдөр", "Цаг", "Өвчтөн", "Эмч", "Үйлчилгээ", "Төлөв"],
                ...data.appointments.map((a) => [
                  a.date!,
                  a.startTime!,
                  a.patient!.name!,
                  a.doctor!.name!,
                  a.service!.name!,
                  statusNames[a.status!],
                ]),
              ],
            })
          }
        >
          <Download size={16} /> Нэгдсэн CSV
        </button>
      </div>
      <div className="reception-stats">
        {metrics.map(([label, key]) => (
          <article key={key}>
            <span>{label}</span>
            <strong>
              {["appointments", "patients"].includes(key)
                ? data.statistics[key]
                : money(data.statistics[key])}
            </strong>
          </article>
        ))}
      </div>
      <h3>Төлбөрийн хэлбэрээр</h3>
      <Table headers={["Хэлбэр", "Цуглуулсан"]}>
        {data.methodBreakdown.map((m) => (
          <tr key={m.name}>
            <td>{m.name}</td>
            <td>{money(m.amount)}</td>
          </tr>
        ))}
      </Table>
      <h3>Өдөр тутмын үзлэг</h3>
      <Table headers={["Огноо", "Өвчтөн", "Эмч", "Төлөв"]}>
        {data.appointments.map((a) => (
          <tr key={a.id}>
            <td>
              {a.date} · {a.startTime}
            </td>
            <td>{a.patient?.name}</td>
            <td>{a.doctor?.name}</td>
            <td>
              <Badge value={a.status!} />
            </td>
          </tr>
        ))}
      </Table>
      <h3>Буцаалтын хүсэлт</h3>
      <Table headers={["ID", "Дүн", "Шалтгаан", "Төлөв"]}>
        {data.refunds.map((r) => (
          <tr key={r.id}>
            <td>{r.id.slice(0, 8)}</td>
            <td>{money(r.amount)}</td>
            <td>{r.reason}</td>
            <td>{r.status}</td>
          </tr>
        ))}
      </Table>
      <h3>Авлагын тайлан (одоогийн)</h3>
      <button
        className="erp-secondary"
        disabled={csv.busy}
        onClick={() =>
          csv.download({
            name: `receivables-${today()}`,
            title: "Төлөгдөөгүй төлбөрийн тайлан",
            period: "Татсан үеийн нийт үлдэгдэл",
            rows: [
              [
                "Нэхэмжлэх",
                "Өвчтөн",
                "Утас",
                "Нийт",
                "Төлсөн",
                "Авлага",
                "Хугацаа",
              ],
              ...data.receivables.map((i) => [
                i.number,
                i.patient.name!,
                i.patient.phone!,
                i.total,
                i.paid,
                i.balance,
                i.dueDate,
              ]),
            ],
          })
        }
      >
        Авлага CSV
      </button>
      <Table
        headers={["Өвчтөн", "Нэхэмжлэх", "Нийт", "Төлсөн", "Авлага", "Хугацаа"]}
      >
        {data.receivables.map((i) => (
          <tr key={i.id}>
            <td>
              {i.patient.name}
              <small>{i.patient.phone}</small>
            </td>
            <td>{i.number.slice(0, 24)}</td>
            <td>{money(i.total)}</td>
            <td>{money(i.paid)}</td>
            <td>{money(i.balance)}</td>
            <td>{i.dueDate}</td>
          </tr>
        ))}
      </Table>
      <h3>Миний кассын ээлж</h3>
      <Table headers={["Нээсэн", "Хаасан", "Зөрүү"]}>
        {data.sessions.map((s) => (
          <tr key={s.id}>
            <td>{clinicTimestamp(s.openedAt)}</td>
            <td>{s.closedAt ? clinicTimestamp(s.closedAt) : "Нээлттэй"}</td>
            <td>{money(s.discrepancy || 0)}</td>
          </tr>
        ))}
      </Table>
      <h3>Миний үйлдлийн түүх (сүүлийн 200)</h3>
      <Table headers={["Огноо", "Үйлдэл", "Бүртгэл"]}>
        {data.activity.map((a) => (
          <tr key={a.id}>
            <td>{clinicTimestamp(a.createdAt)}</td>
            <td>{receptionActionNames[a.action] || "Бүртгэл шинэчилсэн"}</td>
            <td>
              {(
                {
                  invoice: "Нэхэмжлэх",
                  payment: "Төлбөр",
                  queue: "Дараалал",
                  "cash-session": "Кассын ээлж",
                  patients: "Өвчтөн",
                  appointments: "Захиалга",
                  reschedule: "Цаг шилжүүлэх",
                  patient: "Өвчтөн",
                } as Record<string, string>
              )[a.entity] || "Бүртгэл"}
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}
