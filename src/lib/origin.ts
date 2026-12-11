import type { NextRequest } from "next/server";

// Origins allowed to call /api/*: the site itself, NEXT_PUBLIC_SITE_URL, and localhost while developing
function allowedOrigins(req: NextRequest) {
  // Same origin, from the Host header (nextUrl can hold the internal host behind a proxy)
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const list = new Set([req.nextUrl.origin, ...(host ? [`${proto}://${host}`] : [])]);
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) list.add(new URL(site).origin);
  if (process.env.NODE_ENV === "development") list.add("http://localhost:3000");
  return list;
}

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Returns a response to send instead of the route (blocked or preflight), or null to continue
export function assertAllowedOrigin(req: NextRequest): Response | null {
  const origin = req.headers.get("origin");
  const allowed = !origin || allowedOrigins(req).has(origin);
  const cors: Record<string, string> = allowed && origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : { Vary: "Origin" };

  if (req.method === "OPTIONS") {
    if (!allowed || !origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "600" },
    });
  }
  if (!allowed && STATE_CHANGING.has(req.method)) return Response.json({ error: "Forbidden" }, { status: 403 });
  return null;
}

// Adds the CORS header for an allowed cross-origin caller (never "*")
export function withCors(req: NextRequest, res: Response) {
  const origin = req.headers.get("origin");
  if (origin && allowedOrigins(req).has(origin)) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.append("Vary", "Origin");
  }
  return res;
}
