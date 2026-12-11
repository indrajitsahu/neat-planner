import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { assertAllowedOrigin, withCors } from "@/lib/origin";

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;

  // API routes: only allow-listed origins, no wildcard CORS, and no session work
  if (url.pathname.startsWith("/api/")) return assertAllowedOrigin(request) ?? withCors(request, NextResponse.next());

  // If the callback URL is not on Supabase's allow-list, Google returns to the Site URL with ?code=
  // instead. Send that code to the callback so it is never lost by a page redirect.
  const code = url.searchParams.get("code");
  if (code) {
    const to = new URL("/auth/callback", request.url);
    to.searchParams.set("code", code);
    to.searchParams.set("next", url.pathname);
    return NextResponse.redirect(to);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  if (!supabaseUrl || !key) return response;

  // Refresh an expiring session so the auth cookies stay valid across navigations
  const supabase = createServerClient(supabaseUrl, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|auth/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
