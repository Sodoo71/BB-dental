import { ErpWorkspace } from "../workspace";
import { notFound } from "next/navigation";
import { ALL_SECTIONS } from "@/lib/modules";

export default async function Page({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  const sectionName = section?.[0] || "dashboard";
  // Known sections come from lib/modules.ts; access is checked per user.
  if ((section && section.length > 1) || !ALL_SECTIONS.includes(sectionName))
    notFound();
  return <ErpWorkspace />;
}
