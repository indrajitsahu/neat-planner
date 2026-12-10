// Live USD -> INR rate, cached on the server for an hour so clients never hit the upstream APIs directly.
export const revalidate = 3600;

const SOURCES: [string, (j: Record<string, unknown>) => unknown][] = [
  ["https://api.frankfurter.app/latest?from=USD&to=INR", (j) => (j.rates as Record<string, number>)?.INR],
  ["https://open.er-api.com/v6/latest/USD", (j) => (j.rates as Record<string, number>)?.INR],
];

export async function GET() {
  for (const [url, pick] of SOURCES) {
    try {
      const res = await fetch(url, { next: { revalidate: 3600 } });
      if (!res.ok) continue;
      const rate = Number(pick(await res.json()));
      if (rate > 0) return Response.json({ rate, source: new URL(url).host, at: Date.now() });
    } catch {
      // try the next source
    }
  }
  return Response.json({ error: "unavailable" }, { status: 502 });
}
