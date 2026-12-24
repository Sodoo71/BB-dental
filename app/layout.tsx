import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/merriweather/400.css";
import "@fontsource/merriweather/600.css";
import "./styles/design-tokens.css";
import "./globals.css";
import "./erp/erp.css";
import "./v2-theme.css";
import "./styles/bloom.css";
import "./styles/modern-design.css";
import "./components/auth.css";
import "./erp/shell.css";
import "./erp/shared/patient-card.css";
import "./erp/shared/finance-kit.css";
import ThemeToggle from "./components/theme-toggle";
import { ClinicBrandingProvider } from "./components/clinic-branding";

export const metadata: Metadata = {
  title: "BB Dental Clinic",
  description: "BB Dental Clinic · Шүдний эмнэлэг, онлайн цаг захиалга",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="mn" suppressHydrationWarning>
      <body>
        <ClinicBrandingProvider>
          {children}
          <ThemeToggle />
        </ClinicBrandingProvider>
      </body>
    </html>
  );
}
