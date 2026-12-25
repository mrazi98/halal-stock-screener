import { rawGet } from "./http";

export type YahooSession = {
  cookie: string;
  crumb: string;
};

function parseSetCookie(header: string | undefined): string {
  if (!header) return "";
  const map = new Map<string, string>();
  for (const raw of header.split("\n")) {
    const pair = raw.split(";")[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf("=");
    if (eq > 0) map.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return Array.from(map.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join("; ");
}

export async function createYahooSession(): Promise<YahooSession> {
  const warmup = await rawGet("https://fc.yahoo.com/");
  const cookie = parseSetCookie(warmup.headers["set-cookie"]);
  const crumbHit = await rawGet("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: cookie ? { Cookie: cookie } : undefined,
  });
  const mergedCookie = [cookie, parseSetCookie(crumbHit.headers["set-cookie"])]
    .filter(Boolean)
    .join("; ");
  const crumb = crumbHit.text.trim();
  if (crumbHit.status >= 400 || !crumb || crumb.startsWith("{") || crumb.includes("Too Many Requests")) {
    throw new Error("Could not open a Yahoo session");
  }
  return { cookie: mergedCookie, crumb };
}

export function yahooUrl(url: string, session: YahooSession): string {
  const joined = new URL(url);
  if (session.crumb && !joined.searchParams.has("crumb")) {
    joined.searchParams.set("crumb", session.crumb);
  }
  return joined.toString();
}

export function yahooHeaders(session: YahooSession): Record<string, string> {
  return { Cookie: session.cookie, Accept: "application/json" };
}
