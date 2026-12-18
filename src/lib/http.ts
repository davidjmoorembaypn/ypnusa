import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

export interface ApiErrorEnvelope {
  ok: false;
  error: string;
  code?: string;
}

export type ParseJsonResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

export function jsonOk<T extends Record<string, unknown>>(
  body: T,
  init?: ResponseInit,
): NextResponse<{ ok: true } & T> {
  return NextResponse.json({ ok: true, ...body }, init);
}

export function jsonError(
  error: string,
  status = 500,
  code?: string,
  init?: Omit<ResponseInit, "status">,
): NextResponse<ApiErrorEnvelope> {
  return NextResponse.json({ ok: false, error, code }, { ...init, status });
}

export async function parseJsonBody<T = unknown>(request: Request): Promise<ParseJsonResult<T>> {
  try {
    return { ok: true, data: (await request.json()) as T };
  } catch {
    return { ok: false, error: "Request body must be JSON.", code: "INVALID_JSON" };
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a JSON body of at most `maxBytes` actual bytes (not characters, and not the
 * Content-Length the client claims). A larger body is refused without being parsed.
 */
export async function parseJsonBodyLimited<T = unknown>(request: Request, maxBytes: number): Promise<ParseJsonResult<T>> {
  const tooLarge: ParseJsonResult<T> = { ok: false, error: "Request body is too large.", code: "BODY_TOO_LARGE" };
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) return tooLarge;
  try {
    const reader = request.body?.getReader();
    if (!reader) return { ok: false, error: "Request body must be JSON.", code: "INVALID_JSON" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return tooLarge;
      }
      chunks.push(value);
    }
    return { ok: true, data: JSON.parse(Buffer.concat(chunks).toString("utf8")) as T };
  } catch {
    return { ok: false, error: "Request body must be JSON.", code: "INVALID_JSON" };
  }
}

const SAFE_ERROR_CODE = /^[A-Za-z0-9_.-]{1,60}$/;

/**
 * What kind of error it was, with nothing a borrower or a payment provider put in it: the error
 * class and, when it has one, a short machine code. Never the message, the payload or the stack,
 * which can carry names, emails, phone numbers or payment ids into the server log.
 */
export function errorCategory(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const name = SAFE_ERROR_CODE.test(error.name) ? error.name : "Error";
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && SAFE_ERROR_CODE.test(code) ? `${name}:${code}` : name;
}

export function logApiError(route: string, error: unknown): void {
  console.error(`[api] ${route} failed (${errorCategory(error)})`);
}

/** Constant-time string compare — avoids a timing side-channel on secret/token checks. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Machine-to-machine gate. Denies the request unless it presents ADMIN_TOKEN or
 * CRON_SECRET — including when neither is configured, so an endpoint that mutates
 * data or triggers outbound messaging is never open by default.
 */
export function requireSecret(request: Request): NextResponse<ApiErrorEnvelope> | null {
  const configured = [process.env.ADMIN_TOKEN?.trim(), process.env.CRON_SECRET?.trim()].filter(
    (secret): secret is string => Boolean(secret),
  );
  if (configured.length === 0) {
    return jsonError("Unauthorized.", 401, "UNAUTHORIZED");
  }
  return matchSuppliedSecret(request, configured);
}

/**
 * Machine-to-machine gate for the AWS Lambda Stripe-fulfillment forwarder
 * (POST /api/webhooks/fulfill). Deliberately a separate secret from
 * ADMIN_TOKEN/CRON_SECRET — a different caller with a different blast radius —
 * checked via its own header. Fails closed when LAMBDA_FULFILLMENT_SECRET is unset.
 */
export function requireInternalSecret(request: Request): NextResponse<ApiErrorEnvelope> | null {
  const configured = process.env.LAMBDA_FULFILLMENT_SECRET?.trim();
  if (!configured) {
    return jsonError("Unauthorized.", 401, "UNAUTHORIZED");
  }
  const supplied = request.headers.get("x-internal-secret")?.trim();
  if (supplied && safeEqual(supplied, configured)) return null;
  return jsonError("Unauthorized.", 401, "UNAUTHORIZED");
}

/**
 * Gate for lead partners posting to /api/webhooks/leads. With YPNUS_LEAD_WEBHOOK_SECRET set, that is
 * the only secret accepted here (as x-ypnus-secret, x-lead-secret or a Bearer token), and it opens nothing else,
 * so a partner never holds ADMIN_TOKEN or CRON_SECRET. Until it is set, the route keeps
 * accepting those two so existing senders don't break.
 */
export function requireLeadWebhookSecret(request: Request): NextResponse<ApiErrorEnvelope> | null {
  const configured = process.env.YPNUS_LEAD_WEBHOOK_SECRET?.trim();
  if (!configured) return requireSecret(request);
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  const supplied = [request.headers.get("x-ypnus-secret")?.trim(), request.headers.get("x-lead-secret")?.trim(), bearer].filter(
    (secret): secret is string => Boolean(secret),
  );
  if (supplied.some((secret) => safeEqual(secret, configured))) return null;
  return jsonError("Unauthorized.", 401, "UNAUTHORIZED");
}

function matchSuppliedSecret(
  request: Request,
  required: string[],
): NextResponse<ApiErrorEnvelope> | null {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
  const supplied = [
    request.headers.get("x-admin-token")?.trim(),
    request.headers.get("x-cron-secret")?.trim(),
    bearer,
  ].filter((secret): secret is string => Boolean(secret));

  if (supplied.some((secret) => required.some((expected) => safeEqual(secret, expected)))) return null;

  return jsonError("Unauthorized.", 401, "UNAUTHORIZED");
}
