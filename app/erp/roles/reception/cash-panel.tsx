"use client";
import { Feedback } from "../../ui";
import { useClinicCsv } from "../../shared/export-document";
import { clinicTimestamp, methodNames, money } from "@/lib/domain";
import { Table } from "./reception-common";
import { type Session } from "./reception-types";
export function CashPanel({
  sessions,
  onAction,
}: {
  sessions: Session[];
  onAction: (kind: string) => void;
}) {
  const csv = useClinicCsv();
  const current = sessions.find((s) => !s.closedAt);
  return (
    <section className="reception-panel">
      <h2>Кассын ээлж</h2>
      {csv.error && <Feedback>{csv.error}</Feedback>}
      {current ? (
        <>
          <div className="cash-summary-bar">
            <span className="reception-status">Миний ээлж нээлттэй</span>
            <span>
              Эхлэх бэлэн <strong>{money(current.openingCash)}</strong>
            </span>
            <span>
              Кассанд байх бэлэн <strong>{money(current.expected)}</strong>
            </span>
            <span>
              Бэлэн бус <strong>{money(current.nonCash)}</strong>
            </span>
          </div>
          <div className="reception-actions">
            <button
              className="erp-secondary"
              onClick={() => onAction("cash-withdraw")}
            >
              Бэлэн мөнгө гаргах
            </button>
            <button
              className="erp-secondary"
              onClick={() => onAction("cash-close")}
            >
              Ээлж хаах
            </button>
          </div>
        </>
      ) : (
        <button className="erp-primary" onClick={() => onAction("cash-open")}>
          Кассын ээлж нээх
        </button>
      )}
      {current && (
        <details>
          <summary>Энэ ээлжийн төлбөр ба мөнгөний хөдөлгөөн</summary>
          <p>Нээсэн: {clinicTimestamp(current.openedAt)}</p>
          <Table headers={["Төлбөрийн огноо", "Хэлбэр", "Дүн"]}>
            {current.payments.map((p) => (
              <tr key={p.id}>
                <td>{p.date}</td>
                <td>{p.methodName || methodNames[p.method!]}</td>
                <td>
                  {money(p.amount!)}
                  {p.voidedAt ? " · Хүчингүй" : ""}
                </td>
              </tr>
            ))}
          </Table>
          <h3>Бэлэн мөнгө гаргасан</h3>
          {current.withdrawals.map((w) => (
            <p key={w.id}>
              {money(w.amount)} · {w.reason}
            </p>
          ))}
          {!current.withdrawals.length && <p>Мөнгөн зарлага бүртгээгүй.</p>}
        </details>
      )}
      <details>
        <summary>Ээлжийн түүх / Хаалтын тайлан</summary>
        <Table
          headers={[
            "Нээсэн / Хаасан",
            "Эхлэх",
            "Тооцоолсон",
            "Тоолсон",
            "Зөрүү / Тайлбар",
            "",
          ]}
        >
          {sessions.map((s) => (
            <tr key={s.id}>
              <td>
                {clinicTimestamp(s.openedAt)}
                <small>
                  {s.closedAt ? clinicTimestamp(s.closedAt) : "Нээлттэй"}
                </small>
              </td>
              <td>{money(s.openingCash)}</td>
              <td>{money(s.expected)}</td>
              <td>
                {s.actualCash === undefined || s.actualCash === null
                  ? "—"
                  : money(s.actualCash)}
              </td>
              <td>
                {money(s.discrepancy || 0)}
                <small>{s.explanation}</small>
              </td>
              <td>
                <button
                  className="erp-secondary"
                  disabled={csv.busy}
                  onClick={() =>
                    csv.download({
                      name: `cash-${s.id}`,
                      title: "Кассын ээлжийн тайлан",
                      period: `${clinicTimestamp(s.openedAt)} — ${s.closedAt ? clinicTimestamp(s.closedAt) : "Нээлттэй ээлж"}`,
                      reference: s.id,
                      rows: [
                        [
                          "Ээлж",
                          "Эхлэх",
                          "Тооцоолсон",
                          "Тоолсон",
                          "Зөрүү",
                          "Тайлбар",
                        ],
                        [
                          s.id,
                          s.openingCash,
                          s.expected,
                          s.actualCash ?? "",
                          s.discrepancy ?? "",
                          s.explanation,
                        ],
                        [],
                        ["Гүйлгээ", "Хэлбэр", "Дүн"],
                        ...s.payments.map(
                          (p) =>
                            [
                              p.id,
                              p.methodName || methodNames[p.method!],
                              p.amount!,
                            ] as (string | number)[],
                        ),
                      ],
                    })
                  }
                >
                  CSV
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </details>
    </section>
  );
}
