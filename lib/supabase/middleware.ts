import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseEnv } from './config';

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { url, anonKey, isConfigured } = getSupabaseEnv();

  // If Supabase is not configured yet, allow traffic through to avoid breaking the application
  if (!isConfigured) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: Do not use getSession() - getUser() validates with Supabase Auth Server securely
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // 1. Protect /dashboard and /admin routes - redirect unauthenticated users to /login
  if ((pathname.startsWith('/dashboard') || pathname.startsWith('/admin')) && !user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // 2. Redirect logged-in users away from /login, /register, and /forgot-password
  if (user && (pathname === '/login' || pathname === '/register' || pathname === '/forgot-password')) {
    const redirectUrl = request.nextUrl.clone();
    const requestedRedirect = request.nextUrl.searchParams.get('redirect');
    redirectUrl.pathname =
      pathname === '/login' && requestedRedirect && requestedRedirect.startsWith('/')
        ? requestedRedirect
        : '/dashboard';
    redirectUrl.search = '';
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}

