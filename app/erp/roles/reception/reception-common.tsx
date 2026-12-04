"use client";
import { useRef, type ReactNode } from "react";
import { useTableLabels, type Field } from "../../ui";
export const labels: Record<string, string> = {
  dashboard: "Хяналтын самбар",
  patients: "Өвчтөний бүртгэл",
  appointments: "Цаг захиалга",
  visits: "Өнөөдрийн өвчтөнүүд",
  queue: "Өдрийн дараалал",
  payments: "Нэгдсэн POS & Касс",
  transactions: "Төлбөрийн түүх",
  receivables: "Төлөгдөөгүй авлага",
  notifications: "Мэдэгдлүүд",
  reports: "Үйл ажиллагааны тайлан",
};

export const descriptions: Record<string, string> = {
  dashboard:
    "Өнөөдрийн ирц, өвчтөний дараалал, эмчийн хуваарь болон төлбөрөө нэг дор хянана.",
  patients:
    "Өвчтөний бүртгэл, холбоо барих мэдээлэл болон харшлын анхааруулгыг удирдана.",
  appointments:
    "Цаг захиалгыг өдрөөр, 7 хоногоор эсвэл сараар харж баталгаажуулна.",
  visits:
    "Өнөөдөр эмнэлэгт ирсэн өвчтөнүүдийг шалгаж, хүлээн авалтыг бүртгэнэ.",
  queue:
    "Ирсэн өвчтөнийг дараалалд оруулж, эмчид дамжуулан явцыг шинэчилнэ.",
  payments:
    "Нэхэмжлэх, төлбөр, кассын ээлж болон төлөгдөөгүй авлагыг нэг дор хөтөлнө.",
  transactions:
    "Хүлээн авсан төлбөрийн гүйлгээ, төлбөрийн хэлбэр болон баримтыг шалгана.",
  receivables:
    "Төлөгдөөгүй нэхэмжлэх, үлдэгдэл болон хугацаа хэтэрсэн авлагыг хянана.",
  notifications:
    "Өвчтөн, эмч болон ресепшний хоорондын шинэ дохио, мэдэгдлийг хянана.",
  reports:
    "Сонгосон хугацааны захиалга, үйлчилгээ болон төлбөрийн тайланг харна.",
};

export const amountField = (key: string, label: string): Field => ({
  key,
  label,
  type: "number",
  required: true,
  min: 0,
});

export const reasonField: Field = {
  key: "reason",
  label: "Шалтгаан",
  required: true,
  type: "textarea",
  minLength: 3,
};

export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  const tableRef = useRef<HTMLTableElement>(null);
  useTableLabels(tableRef, headers);
  return (
    <div
      className="reception-table"
      tabIndex={0}
      role="region"
      aria-label="Мэдээллийн хүснэгт"
    >
      <table ref={tableRef}>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function shiftDay(date: string, delta: number) {
  const d = new Date(`${date}T12:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function shiftCalendar(date: string, mode: string, direction: number) {
  if (mode !== "month")
    return shiftDay(date, direction * (mode === "week" ? 7 : 1));
  const month = new Date(`${date.slice(0, 7)}-01T12:00Z`);
  month.setUTCMonth(month.getUTCMonth() + direction);
  return month.toISOString().slice(0, 10);
}

export function WaitingTime({ arrivedAt }: { arrivedAt: string }) {
  // The parent refreshes operational data every 30 seconds.
  return (
    <>
      {Math.max(
        0,
        Math.floor(
          (new Date().getTime() - new Date(arrivedAt).getTime()) / 60000,
        ),
      )}{" "}
      мин
    </>
  );
}
