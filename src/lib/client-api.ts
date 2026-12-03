/**
 * Browser-side helper for the app's JSON API routes.
 *
 * Every client widget was repeating the same `fetch` incantation (POST,
 * content-type header, `JSON.stringify`, `res.json()` cast). `postJson`
 * returns both the response and the decoded body so callers keep their own
 * status/envelope handling.
 */

export interface JsonPostResult<T> {
  response: Response;
  data: T | null;
}

export async function postJson<T>(
  url: string,
  body: unknown,
  init?: Omit<RequestInit, "method" | "body">,
): Promise<JsonPostResult<T>> {
  const response = await fetch(url, {
    ...init,
    method: "POST",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    body: JSON.stringify(body),
  });

  const data = (await response.json().catch(() => null)) as T | null;
  // Signed out mid-task on a signed-in page: go sign in, then come straight back here.
  if (response.status === 401 && typeof window !== "undefined" && isSignedInArea(window.location.pathname)) {
    window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
  return { response, data };
}

const SIGNED_IN_PREFIXES = ["/dashboard", "/portal", "/analytics", "/admin", "/onboarding", "/account", "/billing"];

function isSignedInArea(pathname: string): boolean {
  return SIGNED_IN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
