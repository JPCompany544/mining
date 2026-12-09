import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const requestUrl = new URL(request.url);
  const supabase = await createClient();

  try {
    await supabase.auth.signOut();
  } catch {}

  return NextResponse.redirect(new URL('/login?disconnected=1', requestUrl.origin), {
    status: 303,
  });
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const supabase = await createClient();

  try {
    await supabase.auth.signOut();
  } catch {}

  return NextResponse.redirect(new URL('/login?disconnected=1', requestUrl.origin), {
    status: 303,
  });
}
