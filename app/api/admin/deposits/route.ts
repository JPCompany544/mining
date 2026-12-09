import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { isAdminEmail, loadAdminSnapshot } from '@/lib/admin/getAdminData';

export const dynamic = 'force-dynamic';

// GET /api/admin/deposits — List all deposits (with optional status filter)
export async function GET(request: Request) {
  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user || !isAdminEmail(user.email)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const url = new URL(request.url);
    const statusFilter = url.searchParams.get('status');
    const snapshot = await loadAdminSnapshot(statusFilter);

    return NextResponse.json({ deposits: snapshot.deposits, error: snapshot.error });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
