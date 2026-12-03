"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, UserPlus, X } from "lucide-react";
import { roleNames, type Role } from "@/lib/domain";
import { api, Feedback, useResource, type Entity } from "../../ui";

type PendingUser = Entity & {
  id: string;
  name: string;
  phone: string;
  role: Role;
  approvalStatus: string;
  createdAt: string;
};

/**
 * Admin dashboard card: registrations waiting for approval, approved or
 * rejected in one click. The server re-checks ADMIN and the pending state.
 */
export default function PendingRegistrations({
  onChanged,
}: {
  onChanged?: () => void;
}) {
  const [version, setVersion] = useState(0);
  const request = useResource<{ items: PendingUser[] }>("/api/erp/users", version);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const pending = (request.data?.items ?? []).filter(
    (u) => u.approvalStatus === "PENDING",
  );

  async function review(target: PendingUser, status: "APPROVED" | "REJECTED") {
    setBusyId(target.id);
    setError("");
    try {
      await api(`/api/erp/user-approval/${target.id}`, "POST", {
        status,
        role: target.role,
      });
      setVersion((v) => v + 1);
      onChanged?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="dash-card pending-registrations" aria-labelledby="pending-reg-title">
      <header>
        <h3 id="pending-reg-title">
          <UserPlus size={18} aria-hidden="true" /> Хүлээгдэж буй бүртгэл
        </h3>
        <span className="dash-count" aria-label={`${pending.length} бүртгэл`}>
          {request.loading ? "…" : pending.length}
        </span>
      </header>
      {request.error && <Feedback retry={request.retry}>{request.error}</Feedback>}
      {error && <Feedback>{error}</Feedback>}
      {!request.loading && !request.error && pending.length === 0 && (
        <p className="dash-empty">Зөвшөөрөл хүлээж буй бүртгэл алга.</p>
      )}
      <ul>
        {pending.slice(0, 6).map((u) => (
          <li key={u.id}>
            <span>
              <strong>{u.name}</strong>
              <small>
                {roleNames[u.role]} · {u.phone}
              </small>
            </span>
            <span className="pending-actions">
              <button
                type="button"
                className="erp-primary"
                disabled={busyId === u.id}
                aria-label={`${u.name} — зөвшөөрөх`}
                onClick={() => review(u, "APPROVED")}
              >
                <Check size={16} aria-hidden="true" /> Зөвшөөрөх
              </button>
              <button
                type="button"
                className="erp-secondary"
                disabled={busyId === u.id}
                aria-label={`${u.name} — татгалзах`}
                onClick={() => review(u, "REJECTED")}
              >
                <X size={16} aria-hidden="true" /> Татгалзах
              </button>
            </span>
          </li>
        ))}
      </ul>
      {pending.length > 6 && (
        <Link href="/erp/users" className="dash-link">
          Бүгдийг харах ({pending.length})
        </Link>
      )}
    </section>
  );
}
