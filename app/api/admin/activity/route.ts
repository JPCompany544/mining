import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { isAdminEmail, loadAdminSnapshot } from '@/lib/admin/getAdminData';

export const dynamic = 'force-dynamic';

// GET /api/admin/activity — Merged real-time activity feed (DB table + user metadata trails + memory)
export async function GET() {
  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user || !isAdminEmail(user.email)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const snapshot = await loadAdminSnapshot();
    return NextResponse.json({ events: snapshot.events, error: snapshot.error });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
