"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { api, Feedback, LoadingSkeleton, useResource } from "../../ui";

type ModuleRow = {
  key: string;
  label: string;
  description: string;
  core: boolean;
  isDefault: boolean;
  override: boolean | null;
  enabled: boolean;
};

/**
 * «Модулийн эрх»: per-user module toggles. Each row shows whether it follows
 * the role default or was changed, with a reset. The server enforces every
 * rule (own settings module, last active admin) and logs each change.
 */
export default function ModulePermissions({ userId }: { userId: string }) {
  const [version, setVersion] = useState(0);
  const request = useResource<{ role: string; items: ModuleRow[] }>(
    `/api/erp/user-modules/${userId}`,
    version,
  );
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function change(body: Record<string, unknown>, key: string, done: string) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      await api(`/api/erp/user-modules/${userId}`, "POST", body);
      setVersion((v) => v + 1);
      setMessage(done);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (request.error) return <Feedback retry={request.retry}>{request.error}</Feedback>;
  if (!request.data) return <LoadingSkeleton />;
  const changed = request.data.items.filter((m) => m.override !== null).length;

  return (
    <section className="module-permissions" aria-labelledby="module-perm-title">
      <header>
        <h3 id="module-perm-title">Модулийн эрх</h3>
        <button
          type="button"
          className="erp-secondary"
          disabled={!changed || Boolean(busy)}
          onClick={() => change({ reset: true }, "all", "Бүх модуль анхдагч руу буцлаа.")}
        >
          <RotateCcw size={15} aria-hidden="true" /> Бүгдийг анхдагч руу
        </button>
      </header>
      <p className="module-permissions-hint">
        Өөрчлөлт тухайн ажилтны дараагийн хүсэлтээс шууд үйлчилнэ. Эмчийн
        өвчтөний хамрах хүрээ, өөрийн цагийн хязгаар модуль нээгдсэн ч хэвээр.
      </p>
      {error && <Feedback>{error}</Feedback>}
      {message && (
        <p className="reception-success" role="status">
          {message}
        </p>
      )}
      <ul>
        {request.data.items.map((m) => (
          <li key={m.key} className={m.override !== null ? "is-changed" : ""}>
            <label>
              <input
                type="checkbox"
                role="switch"
                checked={m.enabled}
                disabled={m.core || Boolean(busy)}
                aria-describedby={`module-${m.key}-desc`}
                onChange={(e) =>
                  change(
                    { module: m.key, enabled: e.target.checked },
                    m.key,
                    `${m.label}: ${e.target.checked ? "нээлээ" : "хаалаа"}.`,
                  )
                }
              />
              <span>
                <strong>{m.label}</strong>
                <small id={`module-${m.key}-desc`}>{m.description}</small>
              </span>
            </label>
            <span className="module-state">
              <span className={`badge ${m.override === null ? "badge-confirmed" : "badge-pending"}`}>
                {m.core ? "Үндсэн" : m.override === null ? "Анхдагч" : "Өөрчилсөн"}
              </span>
              {m.override !== null && (
                <button
                  type="button"
                  className="link-button"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    change({ module: m.key, enabled: null }, m.key, `${m.label}: анхдагч руу буцлаа.`)
                  }
                >
                  Анхдагч руу буцаах
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
