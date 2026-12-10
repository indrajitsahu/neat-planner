import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// OAuth and email-confirmation links land here with ?code=...; exchange it for a session
// and write the auth cookies straight onto the redirect so the browser receives them.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  const fail = (message: string) => NextResponse.redirect(new URL(`/today?auth_error=${encodeURIComponent(message)}`, request.url));

  if (!code) return fail(searchParams.get("error_description") ?? "Sign-in was cancelled.");

  const response = NextResponse.redirect(new URL(target, request.url));
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return error ? fail(error.message) : response;
}
