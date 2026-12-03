"use client";
import { useState } from "react";
import Link from "next/link";
import { api, Feedback, LoadingSkeleton, useResource, type Entity } from "../../ui";
import { clinicTimestamp, money } from "@/lib/domain";
import { receptionActionNames } from "@/lib/reception-domain";
import { Table } from "./reception-common";
export function Notifications({
  version,
  onRead,
}: {
  version: number;
  onRead: () => void;
}) {
  const request = useResource<{
    events: { id: string; action: string; entity: string; createdAt: string }[];
    pending: Entity[];
    followUps: Entity[];
    outstanding: { id: string; number: string; balance: number }[];
    upcoming: Entity[];
    readAt: string | null;
    asOf: string;
  }>("/api/reception/notifications", version);
  const [error, setError] = useState("");
  const [showRead, setShowRead] = useState(false);
  if (request.error)
    return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;
  const d = request.data;
  return (
    <section className="reception-panel">
      {error && <Feedback>{error}</Feedback>}
      <div className="reception-actions">
        <button
          className="erp-secondary"
          onClick={async () => {
            try {
              await api("/api/reception/notifications-read", "POST", {
                through: d.asOf,
              });
              onRead();
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Уншсан гэж тэмдэглэх
        </button>
        <span>
          {d.events.filter((e) => !d.readAt || e.createdAt > d.readAt).length}{" "}
          шинэ үйл явдал
        </span>
      </div>
      <h3>Баталгаажуулах захиалга</h3>
      {d.pending.length ? (
        d.pending.map((a) => (
          <p key={a.id}>
            <Link href="/erp/appointments">
              Шинэ захиалга · {a.date} · {a.startTime}
            </Link>
          </p>
        ))
      ) : (
        <p>Хүлээгдэж буй захиалга байхгүй.</p>
      )}
      <h3>Өнөөдрийн удахгүй эхлэх үзлэг</h3>
      {d.upcoming.map((a) => (
        <p key={a.id}>
          <Link href="/erp/visits">
            {a.startTime} · {a.patient?.name}
          </Link>
        </p>
      ))}
      {!d.upcoming.length && <p>Удахгүй эхлэх захиалга байхгүй.</p>}
      <h3>Өнөөдрийн давтан үзлэг</h3>
      {d.followUps.map((a) => (
        <p key={a.id}>
          <Link href="/erp/visits">Давтан үзлэг · {a.startTime}</Link>
        </p>
      ))}
      <h3>Төлөх хугацаа болсон авлага</h3>
      {d.outstanding.map((i) => (
        <p key={i.id}>
          <Link href="/erp/receivables">
            {i.number.slice(0, 24)} · {money(i.balance)}
          </Link>
        </p>
      ))}
      <h3>Үйл явдал</h3>
      <label className="reception-check">
        <input
          type="checkbox"
          checked={showRead}
          onChange={(e) => setShowRead(e.target.checked)}
        />
        Уншсан мэдэгдлийг хамт харах
      </label>
      <Table headers={["Огноо", "Үйлдэл", "Хэсэг", "Төлөв"]}>
        {d.events
          .filter((e) => showRead || !d.readAt || e.createdAt > d.readAt)
          .map((e) => (
            <tr key={e.id}>
              <td>{clinicTimestamp(e.createdAt)}</td>
              <td>
                {receptionActionNames[e.action] || "Мэдээлэл шинэчлэгдсэн"}
              </td>
              <td>
                {(
                  {
                    appointments: "Цаг захиалга",
                    reschedule: "Цаг шилжүүлэх",
                    payments: "Төлбөр",
                    payment: "Төлбөр",
                    queue: "Дараалал",
                    leaves: "Хуваарь",
                  } as Record<string, string>
                )[e.entity] || "Үйл ажиллагаа"}
              </td>
              <td>{!d.readAt || e.createdAt > d.readAt ? "Шинэ" : "Уншсан"}</td>
            </tr>
          ))}
      </Table>
      {!d.events.some(
        (e) => showRead || !d.readAt || e.createdAt > d.readAt,
      ) && <p>Шинэ үйл явдал алга.</p>}
    </section>
  );
}
