"use client";
import ReceptionWorkspace from "./reception";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import { canVisitSection, useUser } from "./shell";
import { Feedback } from "./ui";
import Employees from "./roles/admin/employees";
import Profile from "./shared/profile";
import BrandLoader from "../components/brand-loader";
import DoctorHome from "./roles/doctor/doctor-home";
import ReceptionHome from "./roles/reception/reception-home";
import BookingCalendar from "./shared/booking-calendar";
import WorkCalendar from "./shared/work-calendar";
import SettingsPanel from "./roles/admin/settings-panel";
import { StandardWorkspace } from "./shared/standard-workspace";

export function ErpWorkspace() {
  const { section } = useParams<{ section?: string[] }>();
  const sectionName = section?.[0] || "dashboard";
  // All sections share a catch-all route. Follow the current router params,
  // and give each section its own filters, forms and pending data requests.
  return <WorkspaceSection key={sectionName} module={sectionName} />;
}

function WorkspaceSection({ module }: { module: string }) {
  const user = useUser();
  if (!canVisitSection(user, module))
    return <Feedback>Энэ хэсэгт хандах эрхгүй байна.</Feedback>;
  // Front-desk pages run in the reception workspace, also for an admin
  // covering reception (reception mode, or opening those pages directly).
  const frontDeskOnly = ["visits", "transactions", "receivables", "notifications"];
  if (user.role === "RECEPTION" && module === "dashboard") return <ReceptionHome />;
  // Two calendars: bookings (who booked when) and work schedule (who works when).
  if (module === "calendar" || (module === "appointments" && user.role === "RECEPTION"))
    return <Suspense fallback={<BrandLoader />}><BookingCalendar /></Suspense>;
  if (module === "schedules" || module === "leaves")
    return <Suspense fallback={<BrandLoader />}><WorkCalendar /></Suspense>;
  if (user.role === "RECEPTION" || frontDeskOnly.includes(module))
    return <Suspense fallback={<BrandLoader />}><ReceptionWorkspace module={module} /></Suspense>;
  if (user.role === "DOCTOR" && module === "dashboard") return <DoctorHome />;
  if (module === "profile") return <Profile />;
  if (module === "users") return <Employees />;
  if (module === "settings") return <SettingsPanel />;
  return (
    <>
      <Suspense fallback={<BrandLoader />}>
        <StandardWorkspace module={module} />
      </Suspense>
    </>
  );
}
