import { connection } from "next/server";
import { databaseConfigured, db } from "@/lib/db";
import { captureServerError } from "@/lib/monitoring";
import pkg from "../../../package.json";

/**
 * Health check for uptime monitors and deploys. Public, read-only, no
 * secrets: DB reachability, latency and the app version. 503 when the
 * database is unreachable.
 */
export async function GET() {
  await connection();
  const version = process.env.APP_VERSION || pkg.version;
  const started = Date.now();
  let database: { ok: boolean; latencyMs?: number } = { ok: false };
  if (databaseConfigured()) {
    try {
      await db.$queryRaw`SELECT 1`;
      database = { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      captureServerError(error, { kind: "health" });
    }
  }
  return Response.json(
    { status: database.ok ? "ok" : "degraded", version, database, time: new Date().toISOString() },
    { status: database.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
