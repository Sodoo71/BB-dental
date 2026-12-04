import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Нэвтрэх",
    template: "%s · BB Dental",
  },
  description: "BB Dental Clinic ажилтны ERP системд нэвтрэх хуудас.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LoginLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
