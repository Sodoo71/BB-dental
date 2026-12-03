import { randomUUID } from "node:crypto";
import { patientAccess, requireUser } from "@/lib/auth";
import { ApiError, body, json, safe, sameOrigin } from "@/lib/http";
import {
  handoffInvoiceItem,
  intercomSchema,
  type IntercomInput,
} from "@/lib/intercom";
import { db } from "@/lib/db";
import { today } from "@/lib/domain";

export type IntercomSignal = {
  id: string;
  type: IntercomInput["type"];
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
    const data = intercomSchema.parse(await body(req));

    // A doctor always signals as themselves; others may name a doctor.
    const doctorId =
      actor.role === "DOCTOR" ? actor.doctor?.id || undefined : data.doctorId;
    const doctor = doctorId
      ? await db.doctor.findUnique({
          where: { id: doctorId },
          select: { id: true, name: true },
        })
      : null;
    if (doctorId && !doctor) throw new ApiError(404, "Эмч олдсонгүй.");

    let patient: { id: string; name: string } | null = null;
    if (data.patientId) {
      await patientAccess(actor, data.patientId);
      patient = await db.patient.findFirst({
        where: { id: data.patientId, active: true },
        select: { id: true, name: true },
      });
      if (!patient) throw new ApiError(404, "Өвчтөн олдсонгүй.");
    }

    let invoiceId: string | undefined;
    let amount: number | undefined;

    // Zero-Paper Handoff: stage a DRAFT invoice. The price comes only from
    // Service.price in the database; reception can add more services on POS.
    if (data.type === "HANDOFF_INVOICE" && patient) {
      let appointmentId: string | undefined;
      if (data.appointmentId) {
        const appointment = await db.appointment.findUnique({
          where: { id: data.appointmentId },
          select: { id: true, patientId: true, doctorId: true },
        });
        if (
          !appointment ||
          appointment.patientId !== patient.id ||
          (actor.role === "DOCTOR" && appointment.doctorId !== doctorId)
        )
          throw new ApiError(400, "Захиалгын мэдээлэл зөрж байна.");
        appointmentId = appointment.id;
      }
      const service = data.serviceId
        ? await db.service.findUnique({
            where: { id: data.serviceId },
            select: { id: true, name: true, price: true, active: true },
          })
        : null;
      if (data.serviceId && !service)
        throw new ApiError(404, "Үйлчилгээ олдсонгүй.");
      const item = service ? handoffInvoiceItem(service) : null;
      if (service && !item)
        throw new ApiError(400, "Идэвхтэй үйлчилгээ сонгоно уу.");
      const invoice = await db.invoice.create({
        data: {
          patientId: patient.id,
          appointmentId,
          dueDate: today(),
          number: `BB-${today()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          createdById: actor.id,
          status: "DRAFT",
          ...(item ? { items: { create: [item] } } : {}),
        },
      });
      invoiceId = invoice.id;
      amount = item?.unitPrice;
    }

    const doctorName = doctor?.name || "Эмч";
    const patientName = patient?.name || "";
    let defaultMsg = "";
    let targetRole = "RECEPTION";
    switch (data.type) {
      case "PATIENT_ARRIVED":
        targetRole = "DOCTOR";
        defaultMsg = `Өвчтөн ${patientName} ирлээ / бэлэн байна.`;
        break;
      case "CALL_NEXT":
        defaultMsg = `${doctorName}: Дараагийн өвчтөнийг оруулна уу.`;
        break;
      case "XRAY_REQUEST":
        defaultMsg = `${doctorName}: Өвчтөн ${patientName}-д рентген зураг авахуулна уу.`;
        break;
      case "DELAY_15":
        defaultMsg = `${doctorName}: Үзлэг 15 минут сунаж байна.`;
        break;
      case "HANDOFF_INVOICE":
        defaultMsg = `${doctorName}: Өвчтөн ${patientName}-ийн төлбөрийг касс руу илгээлээ.`;
        break;
    }

    const signal: IntercomSignal = {
      id: randomUUID(),
      type: data.type,
      senderRole: actor.role,
      senderName: actor.name,
      targetRole,
      doctorId: doctor?.id,
      doctorName: doctor?.name,
      patientId: patient?.id,
      patientName: patient?.name,
      message: data.message || defaultMsg,
      note: data.note,
      amount,
      invoiceId,
      timestamp: Date.now(),
    };

    signalBuffer.unshift(signal);
    if (signalBuffer.length > MAX_SIGNALS) signalBuffer.pop();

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
