import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { json, safe, sameOrigin } from "@/lib/http";
import { today } from "@/lib/domain";

export async function GET(req: Request) {
  return safe(async () => {
    sameOrigin(req);
    await requireUser(["ADMIN", "DOCTOR", "RECEPTION"]);
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() || "";

    if (!q || q.length < 2) {
      return json({ items: [] });
    }

    const todayStr = today();
    const patients = await db.patient.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
        ],
      },
      include: {
        appointments: {
          orderBy: { date: "desc" },
          take: 3,
          include: {
            doctor: { select: { name: true } },
          },
        },
        invoices: {
          include: {
            payments: {
              where: { voidedAt: null },
              select: { amount: true },
            },
          },
        },
        treatments: {
          orderBy: { date: "desc" },
          take: 1,
          select: {
            date: true,
            procedure: true,
          },
        },
      },
      take: 12,
    });

    const items = patients.map((p) => {
      const todayAppt = p.appointments.find((a) => a.date === todayStr);
      const lastAppt = p.appointments[0];
      const lastTreatment = p.treatments[0];
      const lastVisit = lastTreatment?.date || lastAppt?.date || null;
      const unpaidBalance = p.invoices.reduce((sum, inv) => {
        if (inv.status === "VOID") return sum;
        const paid = inv.payments.reduce((s, pay) => s + pay.amount, 0);
        return sum + Math.max(0, inv.total - paid);
      }, 0);

      const birthYear = p.birthDate ? p.birthDate.slice(0, 4) : null;

      return {
        id: p.id,
        name: p.name,
        phone: p.phone,
        birthYear,
        lastVisit,
        todayAppointment: todayAppt
          ? {
              time: todayAppt.startTime,
              status: todayAppt.status,
              doctor: todayAppt.doctor?.name,
            }
          : null,
        unpaidBalance,
      };
    });

    return json({ items });
  });
}
