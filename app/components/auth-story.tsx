import Link from "next/link";
import { ClinicLogo } from "./clinic-branding";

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
