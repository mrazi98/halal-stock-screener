import { request } from "undici";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";

export async function rawGet(
  url: string,
  options?: { headers?: Record<string, string>; timeoutMs?: number },
): Promise<{ status: number; text: string; headers: Record<string, string> }> {
  const timeout = options?.timeoutMs ?? 20_000;
  const response = await request(url, {
    method: "GET",
    headers: {
      "user-agent": USER_AGENT,
      accept: "*/*",
      ...(options?.headers ?? {}),
    },
    bodyTimeout: timeout,
    headersTimeout: timeout,
  });
  const text = await response.body.text();
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(response.headers)) {
    if (typeof value === "string") headers[key.toLowerCase()] = value;
    else if (Array.isArray(value) && value.length > 0) {
      headers[key.toLowerCase()] = key.toLowerCase() === "set-cookie" ? value.join("\n") : value.join("; ");
    }
  }
  return { status: response.statusCode, text, headers };
}

export async function rawGetJson<T>(
  url: string,
  options?: { headers?: Record<string, string>; timeoutMs?: number },
): Promise<{ status: number; data: T; headers: Record<string, string> }> {
  const response = await rawGet(url, options);
  return {
    status: response.status,
    headers: response.headers,
    data: response.text ? (JSON.parse(response.text) as T) : ({} as T),
  };
}
