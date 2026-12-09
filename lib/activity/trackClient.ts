"use client";

function getVisitorId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    let id = localStorage.getItem("chukohash_visitor_id");
    if (!id) {
      id = "v_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem("chukohash_visitor_id", id);
    }
    return id;
  } catch {
    return "anon";
  }
}

function getKnownEmail(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem("chukohash_user_email");
  } catch {
    return null;
  }
}

export function trackActivity(
  action: string,
  label: string,
  details?: Record<string, unknown>,
  explicitPage?: string
): void {
  if (typeof window === "undefined") return;

  const page = explicitPage || window.location.pathname || "/";
  // Do not track admin's own clicks inside /admin
  if (page.startsWith("/admin")) return;

  const payload = JSON.stringify({
    visitor_id: getVisitorId(),
    user_email: getKnownEmail(),
    action,
    label,
    page,
    details: details || null,
  });

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/activity", blob)) {
        return;
      }
    }
  } catch {}

  fetch("/api/activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}
