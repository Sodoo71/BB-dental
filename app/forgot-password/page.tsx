import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Нууц үг сэргээх · BB Dental Clinic",
  robots: { index: false, follow: false },
};
import AuthPortal from "../components/auth-portal";
export default function ForgotPasswordPage() {
  return <AuthPortal initialMode="forgot" />;
}
