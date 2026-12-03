import BrandLoader from "../components/brand-loader";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { ErpShell } from "./shell";
import { effectiveModules } from "@/lib/modules";
import "./doctor-home.css";
async function Protected({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  return (
    <ErpShell
      user={{
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        doctorId: user.doctor?.id,
        imageUrl: user.doctor?.imageUrl,
        modules: [...effectiveModules(user.role)],
      }}
    >
      {children}
    </ErpShell>
  );
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<BrandLoader fullScreen />}>
      <Protected>{children}</Protected>
    </Suspense>
  );
}
