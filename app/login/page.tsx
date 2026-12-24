import type { Metadata } from "next";
import AuthPortal from "../components/auth-portal";

export const metadata: Metadata = {
  title: "Ажилтны нэвтрэх · BB Dental Clinic",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return <AuthPortal initialMode="login" />;
}
