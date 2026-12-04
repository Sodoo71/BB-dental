import test from "node:test";
import assert from "node:assert/strict";
import {
  captureServerError,
  errorSummary,
  parseSentryDsn,
  sentryEnvelope,
} from "../lib/monitoring";

test("Sentry DSN is parsed only when valid", () => {
  assert.deepEqual(parseSentryDsn("https://abc123@o1.ingest.sentry.io/4507"), {
    key: "abc123",
    host: "o1.ingest.sentry.io",
    projectId: "4507",
    protocol: "https:",
  });
  for (const bad of ["", undefined, null, "not a url", "https://o1.ingest.sentry.io/4507", "https://k@host/abc"])
    assert.equal(parseSentryDsn(bad as string), null, String(bad));
});

test("envelope carries the error type, message and tags", () => {
  const dsn = parseSentryDsn("https://k@sentry.example/42")!;
  const lines = sentryEnvelope(dsn, new TypeError("boom"), { kind: "request", path: "/api/x" }, new Date(0), "e1").split("\n");
  assert.equal(lines.length, 3);
  assert.deepEqual(JSON.parse(lines[1]), { type: "event" });
  const event = JSON.parse(lines[2]);
  assert.equal(event.event_id, "e1");
  assert.deepEqual(event.exception.values[0], { type: "TypeError", value: "boom" });
  assert.deepEqual(event.tags, { kind: "request", path: "/api/x" });
});

test("without SENTRY_DSN reporting only logs and never throws", () => {
  const previous = process.env.SENTRY_DSN;
  delete process.env.SENTRY_DSN;
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  let fetched = false;
  const logged: string[] = [];
  globalThis.fetch = (async () => {
    fetched = true;
    return new Response();
  }) as typeof fetch;
  console.error = (line: string) => logged.push(line);
  try {
    assert.doesNotThrow(() => captureServerError(new Error("db down"), { kind: "health" }));
    assert.equal(fetched, false);
    assert.match(logged[0], /"kind":"health"/);
    assert.match(logged[0], /db down/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
    if (previous !== undefined) process.env.SENTRY_DSN = previous;
  }
});

test("error summaries are bounded", () => {
  const summary = errorSummary(new Error("x".repeat(2000)));
  assert.equal(summary.message.length, 500);
  assert.equal(errorSummary("plain").name, "UnknownError");
});
