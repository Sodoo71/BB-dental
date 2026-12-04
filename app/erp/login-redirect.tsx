"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import BrandLoader from "../components/brand-loader";

/** Sends a signed-out visitor to login and back to this page afterwards. */
export default function LoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    const next = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [router]);
  return <BrandLoader fullScreen />;
}
