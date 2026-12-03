/**
 * Central server error reporting.
 * - Always logs a structured, secret-free line (name, message, context).
 * - When SENTRY_DSN is set, also sends the event to Sentry over its HTTP
 *   envelope API (no SDK; works on Cloudflare). Without a DSN nothing else
 *   happens, and reporting never throws or slows the request down.
 */
export type SentryDsn = { key: string; host: string; projectId: string; protocol: string };

export function parseSentryDsn(dsn?: string | null): SentryDsn | null {
  if (!dsn) return null;
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+/, "").split("/").pop() || "";
    if (!url.username || !/^\d+$/.test(projectId) || !["https:", "http:"].includes(url.protocol))
      return null;
    return { key: url.username, host: url.host, projectId, protocol: url.protocol };
  } catch {
    return null;
  }
}

export function errorSummary(error: unknown) {
  if (error instanceof Error)
    return { name: error.name, message: error.message.slice(0, 500), stack: error.stack?.slice(0, 4000) };
  return { name: "UnknownError", message: String(error).slice(0, 500) };
}

/** Builds a Sentry envelope (header line, item header, event). */
export function sentryEnvelope(
  dsn: SentryDsn,
  error: unknown,
  context: Record<string, string | number | undefined> = {},
  now = new Date(),
  eventId = crypto.randomUUID().replace(/-/g, ""),
) {
  const summary = errorSummary(error);
  const event = {
    event_id: eventId,
    timestamp: now.toISOString(),
    platform: "javascript",
    level: "error",
    release: process.env.APP_VERSION || undefined,
    environment: process.env.NODE_ENV || "production",
    exception: { values: [{ type: summary.name, value: summary.message }] },
    tags: Object.fromEntries(
      Object.entries(context).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
    ),
  };
  return [
    JSON.stringify({ event_id: eventId, sent_at: now.toISOString() }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(event),
  ].join("\n");
}

export function captureServerError(
  error: unknown,
  context: Record<string, string | number | undefined> = {},
) {
  const summary = errorSummary(error);
  console.error(
    JSON.stringify({ level: "error", at: new Date().toISOString(), ...context, error: { name: summary.name, message: summary.message } }),
  );
  const dsn = parseSentryDsn(process.env.SENTRY_DSN);
  if (!dsn) return;
  const url = `${dsn.protocol}//${dsn.host}/api/${dsn.projectId}/envelope/`;
  void fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=bb-dental/1.0`,
    },
    body: sentryEnvelope(dsn, error, context),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}
