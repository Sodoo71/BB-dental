"use client";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CreditCard,
  Stethoscope,
  Users,
} from "lucide-react";
import { useUser } from "../shell";
import AdminDashboard from "../roles/admin/admin-dashboard";
import { roleNames, today } from "@/lib/domain";
export default function RoleHome() {
  const user = useUser();
  // Admin: the dashboard itself is the home (greeting lives in the page title,
  // navigation in the sidebar).
  if (user.role === "ADMIN") return <AdminDashboard />;
  const actions =
    user.role === "RECEPTION"
        ? [
            {
              href: "/erp/appointments",
              name: "Цаг бүртгэх",
              text: "Өвчтөн, үйлчилгээ, боломжит цаг",
              icon: CalendarDays,
            },
            {
              href: "/erp/patients",
              name: "Өвчтөний карт",
              text: "Үзлэгийн түүх, давтан захиалга",
              icon: Users,
            },
            {
              href: "/erp/payments",
              name: "Касс, төлбөр",
              text: "Өвчтөний төлбөр бүртгэх",
              icon: CreditCard,
            },
          ]
        : [
            {
              href: "/erp/calendar",
              name: "Миний үзлэг",
              text: "Өдрийн захиалга, багийн хуваарь",
              icon: CalendarDays,
            },
            {
              href: "/erp/treatments",
              name: "Эмчилгээ бүртгэх",
              text: "Шүдний зураг, онош, эмчилгээ",
              icon: Stethoscope,
            },
            {
              href: "/erp/patients",
              name: "Миний өвчтөн",
              text: "Карт, дотоод тэмдэглэл, шилжүүлэг",
              icon: Users,
            },
          ];
  return (
    <section className={`role-home role-${user.role.toLowerCase()}`}>
      <div className="role-welcome">
        <div>
          <span>
            {roleNames[user.role]} · {today()}
          </span>
          <h2>Сайн байна уу, {user.name}</h2>
          <p>
            {user.role === "RECEPTION"
                ? "Өдрийн захиалга, өвчтөний бүртгэл болон кассын ажлаа эндээс эхлүүлээрэй."
                : "Өөрийн үзлэг, эмчилгээ болон өвчтөний мэдээллээ хялбар удирдаарай."}
          </p>
        </div>
        <span className="role-welcome-mark">BB</span>
      </div>
      <div className="role-actions">
        {actions.map((a) => (
          <Link key={a.href} href={a.href}>
            <span className="role-action-icon">
              <a.icon size={22} />
            </span>
            <span>
              <strong>{a.name}</strong>
              <small>{a.text}</small>
            </span>
            <ArrowUpRight size={18} />
          </Link>
        ))}
      </div>
    </section>
  );
}
