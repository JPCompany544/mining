"use client";

import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { useMiningStore } from "@/app/store/useMiningStore";
import { trackActivity } from "@/lib/activity/trackClient";

/**
 * Cleanly stops active local mining state, clears browser & server Supabase cookies,
 * and navigates neatly to /login via /auth/logout so middleware cannot bounce back.
 */
export async function disconnectAndRedirectToLogin(): Promise<void> {
  try {
    trackActivity("auth_logout", "Disconnected & signed out");
  } catch {}

  try {
    const store = useMiningStore.getState();
    if (store.isMining || store.currentSession) {
      store.stopMining(false);
    }
    store.setUserEmail("");
  } catch {}

  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem("chukohash_user_email");
    } catch {}
  }

  try {
    const { isConfigured } = getSupabaseEnv();
    if (isConfigured) {
      const supabase = createClient();
      await Promise.race([
        supabase.auth.signOut({ scope: "local" }),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }
  } catch {}

  if (typeof window !== "undefined") {
    window.location.assign("/auth/logout");
  }
}
