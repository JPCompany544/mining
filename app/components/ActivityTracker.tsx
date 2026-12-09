"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackActivity } from "@/lib/activity/trackClient";

export default function ActivityTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    if (lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;

    const pageNameMap: Record<string, string> = {
      "/": "Homepage",
      "/infrastructure": "Infrastructure & Plans",
      "/dashboard": "Mining Dashboard",
      "/login": "Login Page",
      "/register": "Registration Page",
      "/forgot-password": "Forgot Password",
      "/reset-password": "Reset Password",
    };

    const pageLabel = pageNameMap[pathname] || pathname;
    trackActivity("page_view", `Opened ${pageLabel}`, { path: pathname }, pathname);
  }, [pathname]);

  return null;
}
