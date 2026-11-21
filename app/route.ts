import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "BB Dental Clinic API",
    version: "2.0.0",
    docs: {
      auth: "/api/auth",
      reception: "/api/reception",
      erp: "/api/erp",
      public: "/api/public",
      export: "/api/export",
      upload: "/api/upload",
      profile: "/api/profile",
      paymentMethods: "/api/payment-methods",
      branding: "/api/branding",
      telegram: "/api/telegram/webhook",
    },
    timestamp: new Date().toISOString(),
  });
}
