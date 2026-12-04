import Link from "next/link";
import { CalendarDays, ShieldCheck, Users } from "lucide-react";
import { ClinicLogo } from "./clinic-branding";

const FEATURES = [
  {
    icon: CalendarDays,
    title: "Цаг захиалга, эмчийн хуваарь",
    description:
      "Өдрийн үзлэгийн хуваарь болон санал болгох цагийг хялбар хянана.",
  },
  {
    icon: Users,
    title: "Үйлчлүүлэгчийн мэдээлэл",
    description:
      "Эмчилгээний түүх, карт болон холбоо барих мэдээллийг нэг дор хадгална.",
  },
  {
    icon: ShieldCheck,
    title: "Ажилтны эрхийн удирдлага",
    description: "Эмч, ресепшн болон админы хандах эрхийг аюулгүй зохицуулна.",
  },
];

export default function AuthStory() {
  return (
    <aside className="login-story" aria-label="BB Dental ERP танилцуулга">
      <div className="story-glow" aria-hidden="true" />

      <Link href="/" className="auth-brand" aria-label="BB Dental нүүр хуудас">
        <span className="brand-logo-wrap">
          <ClinicLogo alt="" width={44} height={44} />
        </span>
        <span className="brand-text">
          <strong>BB Dental</strong>
          <small>ШҮДНИЙ ЭМНЭЛЭГ</small>
        </span>
      </Link>

      <div className="auth-story-copy">
        <span className="login-eyebrow">ЭМНЭЛГИЙН АЖЛЫН СИСТЕМ</span>
        <h1>
          Сайн тусламж.
          <br />
          Цэгцтэй удирдлага.
        </h1>
        <p className="story-lead">
          Эмнэлгийн өдөр тутмын ажлыг нэг дороос, илүү хялбар удирдаарай.
        </p>

        <ul className="auth-features">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <li key={title} className="auth-feature-item">
              <span className="feature-icon-box" aria-hidden="true">
                <Icon size={18} strokeWidth={2.1} />
              </span>
              <div className="feature-text">
                <strong>{title}</strong>
                <span>{description}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="auth-story-footer">
        Эмнэлгийн ажилтнуудад зориулсан систем
      </p>
    </aside>
  );
}

export function AuthMobileBrand() {
  return (
    <Link
      href="/"
      className="auth-brand auth-mobile-brand"
      aria-label="BB Dental нүүр хуудас"
    >
      <span className="brand-logo-wrap is-compact">
        <ClinicLogo alt="" width={36} height={36} />
      </span>
      <span className="brand-text is-dark">
        <strong>BB Dental</strong>
        <small>ШҮДНИЙ ЭМНЭЛЭГ</small>
      </span>
    </Link>
  );
}
