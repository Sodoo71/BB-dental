"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClinicLogo } from "./clinic-branding";
import { CLINIC_KIND, DEFAULT_CLINIC_NAME, DEFAULT_HERO_TITLE, STAFF_LOGIN_LABEL } from "./site-copy";

type PublicClinic = { clinicName?: string; heroTitle?: string };
let cached: PublicClinic | null = null;

/** The clinic name and headline the home page shows (admin-editable). */
function usePublicClinic() {
  const [clinic, setClinic] = useState<PublicClinic>(cached ?? {});
  useEffect(() => {
    if (cached) return;
    const controller = new AbortController();
    fetch("/api/public/clinic", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!body?.clinic) return;
        cached = body.clinic;
        setClinic(body.clinic);
      })
      .catch(() => {
        // Offline or blocked: keep the built-in defaults.
      });
    return () => controller.abort();
  }, []);
  return clinic;
}

/** Gradient brand panel beside every sign-in form (hidden on phones). */
export default function AuthStory() {
  const clinic = usePublicClinic();
  const name = clinic.clinicName?.trim() || DEFAULT_CLINIC_NAME;
  const headline = (clinic.heroTitle?.trim() || DEFAULT_HERO_TITLE).split("\n").filter(Boolean);
  return (
    <aside className="login-story" aria-label={`${name} · ${STAFF_LOGIN_LABEL}`}>
      <Link href="/" className="auth-brand" aria-label={`${name} нүүр хуудас`}>
        <ClinicLogo alt="" width={48} height={48} />
        <strong>{name}</strong>
      </Link>
      <div className="auth-story-copy">
        <span>{CLINIC_KIND}</span>
        <p>
          {headline.map((line, i) => (
            <span key={i} className="auth-story-line">
              {line}
            </span>
          ))}
        </p>
      </div>
    </aside>
  );
}

/** Small mark above the form heading; doubles as the brand on phones. */
export function AuthMark() {
  const clinic = usePublicClinic();
  const name = clinic.clinicName?.trim() || DEFAULT_CLINIC_NAME;
  return (
    <Link href="/" className="auth-mark" aria-label={`${name} нүүр хуудас`}>
      <ClinicLogo alt="" width={40} height={40} />
    </Link>
  );
}
