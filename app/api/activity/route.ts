import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { saveMemoryActivity, ActivityEvent } from '@/lib/activity/activityStore';

// POST /api/activity — Record user click / navigation event
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || !body.action || !body.label) {
      return NextResponse.json({ error: 'Invalid event payload' }, { status: 400 });
    }

    let userId: string | null = null;
    let userEmail: string | null = body.user_email || null;
    let existingMeta: Record<string, unknown> = {};

    try {
      const supabase = await createServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        userId = user.id;
        userEmail = user.email || userEmail;
        existingMeta = (user.user_metadata as Record<string, unknown>) || {};
      }
    } catch {}

    const nowIso = new Date().toISOString();
    const event: ActivityEvent = {
      id: randomUUID(),
      visitor_id: String(body.visitor_id || 'anon'),
      user_id: userId,
      user_email: userEmail,
      action: String(body.action),
      label: String(body.label),
      page: String(body.page || '/'),
      details: body.details && typeof body.details === 'object' ? body.details : null,
      created_at: nowIso,
    };

    // Always store in memory for immediate display
    saveMemoryActivity(event);

    const adminClient = getAdminClient();
    if (adminClient) {
      // Try inserting into public.user_activity table if created
      const { error: insertErr } = await adminClient
        .from('user_activity')
        .insert({
          id: event.id,
          visitor_id: event.visitor_id,
          user_id: event.user_id,
          user_email: event.user_email,
          action: event.action,
          label: event.label,
          page: event.page,
          details: event.details,
          created_at: event.created_at,
        });

      // Also persist live status & rolling 15-event trail onto authenticated user's metadata
      // so it survives across Vercel serverless instances even without running activity-schema.sql!
      if (userId) {
        const prevTrail = Array.isArray(existingMeta.activity_trail)
          ? (existingMeta.activity_trail as ActivityEvent[])
          : [];
        const nextTrail = [event, ...prevTrail].slice(0, 15);

        await adminClient.auth.admin
          .updateUserById(userId, {
            user_metadata: {
              ...existingMeta,
              last_page: event.page,
              last_action: event.label,
              last_action_type: event.action,
              last_seen_at: nowIso,
              activity_trail: nextTrail,
            },
          })
          .catch(() => {});
      } else if (insertErr) {
        // Silently rely on memory store for anonymous visitors if table hasn't been created yet
      }
    }

    return NextResponse.json({ ok: true, id: event.id }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
