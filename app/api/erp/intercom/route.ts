import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { body, json, safe, sameOrigin } from "@/lib/http";
import { db } from "@/lib/db";
import { today } from "@/lib/domain";

export type IntercomSignal = {
  id: string;
  type:
    | "PATIENT_ARRIVED"
    | "CALL_NEXT"
    | "XRAY_REQUEST"
    | "DELAY_15"
    | "HANDOFF_INVOICE";
  senderRole: string;
  senderName: string;
  targetRole?: string;
  doctorId?: string;
  doctorName?: string;
  patientId?: string;
  patientName?: string;
  message: string;
  note?: string;
  invoiceId?: string;
  amount?: number;
  timestamp: number;
};

// In-memory ring buffer of active intercom signals for fast real-time polling
const signalBuffer: IntercomSignal[] = [];
const MAX_SIGNALS = 100;

export async function GET(req: Request) {
  return safe(async () => {
    const actor = await requireUser(["ADMIN", "DOCTOR", "RECEPTION"]);
    const now = Date.now();
    // Keep signals from the last 20 minutes
    const validSince = now - 20 * 60 * 1000;
    const activeSignals = signalBuffer.filter((s) => s.timestamp >= validSince);

    // Filter relevant signals for current actor
    const relevant = activeSignals.filter((s) => {
      if (actor.role === "ADMIN") return true;
      if (actor.role === "DOCTOR") {
        return (
          s.targetRole === "DOCTOR" ||
          (actor.doctor?.id && s.doctorId === actor.doctor.id) ||
          s.type === "PATIENT_ARRIVED"
        );
      }
      if (actor.role === "RECEPTION") {
        return (
          s.targetRole === "RECEPTION" ||
          s.senderRole === "DOCTOR" ||
          ["CALL_NEXT", "XRAY_REQUEST", "DELAY_15", "HANDOFF_INVOICE"].includes(
            s.type,
          )
        );
      }
      return true;
    });

    return json({ signals: relevant });
  });
}

export async function POST(req: Request) {
  return safe(async () => {
    sameOrigin(req);
    const actor = await requireUser(["ADMIN", "DOCTOR", "RECEPTION"]);
    const data = (await body(req)) as {
      type: IntercomSignal["type"];
      doctorId?: string;
      doctorName?: string;
      patientId?: string;
      patientName?: string;
      message?: string;
      note?: string;
      amount?: number;
      serviceId?: string;
      serviceName?: string;
    };

    let invoiceId: string | undefined;

    // Zero-Paper Handoff: if doctor sends invoice, create/stage it in the database immediately!
    if (data.type === "HANDOFF_INVOICE" && data.patientId) {
      const patient = await db.patient.findUnique({
        where: { id: data.patientId },
      });
      if (patient) {
        const fallbackService = await db.service.findFirst({
          where: { active: true },
        });
        const targetServiceId = data.serviceId || fallbackService?.id;

        if (targetServiceId) {
          const service = await db.service.findUnique({
            where: { id: targetServiceId },
          });
          const price = data.amount || service?.price || 50000;

          const invoice = await db.invoice.create({
            data: {
              patientId: patient.id,
              dueDate: today(),
              number: `BB-${today()}-${randomUUID().slice(0, 8).toUpperCase()}`,
              createdById: actor.id,
              status: "DRAFT",
              total: price,
              items: {
                create: [
                  {
                    serviceId: targetServiceId,
                    description:
                      data.serviceName ||
                      service?.name ||
                      "Шүдний үзлэг, эмчилгээ",
                    quantity: 1,
                    unitPrice: price,
                  },
                ],
              },
            },
          });
          invoiceId = invoice.id;
        }
      }
    }

    let defaultMsg = "";
    let targetRole = "RECEPTION";

    switch (data.type) {
      case "PATIENT_ARRIVED":
        targetRole = "DOCTOR";
        defaultMsg = `Өвчтөн ${data.patientName || ""} ирлээ / бэлэн байна.`;
        break;
      case "CALL_NEXT":
        targetRole = "RECEPTION";
        defaultMsg = `${data.doctorName || "Эмч"}: Дараагийн өвчтөнийг оруулна уу.`;
        break;
      case "XRAY_REQUEST":
        targetRole = "RECEPTION";
        defaultMsg = `${data.doctorName || "Эмч"}: Өвчтөн ${data.patientName || ""}-д рентген зураг авахуулна уу.`;
        break;
      case "DELAY_15":
        targetRole = "RECEPTION";
        defaultMsg = `${data.doctorName || "Эмч"}: Үзлэг 15 минут сунаж байна.`;
        break;
      case "HANDOFF_INVOICE":
        targetRole = "RECEPTION";
        defaultMsg = `${data.doctorName || "Эмч"}: Өвчтөн ${data.patientName || ""}-ийн төлбөрийг касс руу илгээлээ.`;
        break;
    }

    const signal: IntercomSignal = {
      id: randomUUID(),
      type: data.type,
      senderRole: actor.role,
      senderName: actor.name,
      targetRole,
      doctorId: data.doctorId,
      doctorName: data.doctorName,
      patientId: data.patientId,
      patientName: data.patientName,
      message: data.message || defaultMsg,
      note: data.note,
      amount: data.amount,
      invoiceId,
      timestamp: Date.now(),
    };

    signalBuffer.unshift(signal);
    if (signalBuffer.length > MAX_SIGNALS) signalBuffer.pop();

    // Log to AuditLog for persistence
    await db.auditLog.create({
      data: {
        actorId: actor.id,
        action: `INTERCOM_${data.type}`,
        entity: "intercom",
        entityId: signal.id,
      },
    });

    return json({ ok: true, signal, invoiceId });
  });
}
