import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { json, safe, sameOrigin } from "@/lib/http";
import { today } from "@/lib/domain";
import { globalSearchArgs, summarizeSearchPatient } from "@/lib/global-search";

export async function GET(req: Request) {
  return safe(async () => {
    sameOrigin(req);
    const user = await requireUser(["ADMIN", "DOCTOR", "RECEPTION"]);
    const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 80) || "";
    if (q.length < 2) return json({ items: [] });

    // Doctor scope (own + transferred patients) is applied to the patient
    // query and to every nested relation inside globalSearchArgs.
    const patients = await db.patient.findMany(globalSearchArgs(user, q));
    const todayStr = today();
    return json({
      items: patients.map((p) => summarizeSearchPatient(p, todayStr)),
    });
  });
}
