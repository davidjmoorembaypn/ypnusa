import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { signValue } from "@/lib/session";
import { readJson, updateJson } from "@/lib/storage/atomicJson";
import { pendingActionsPath } from "./paths";

/**
 * Human-in-the-loop gate for every tool that changes something.
 *
 * When Cerebro proposes such a tool, nothing runs. A pending action is stored and signed with
 * HMAC-SHA256 over { actionId, userId, toolName, payloadHash, expiresAt, nonce }. Approval needs the
 * signature back, from the same signed-in user, before it expires, and only once. The payload that
 * runs is the one stored on the server, checked against the signed hash; the browser never sends it.
 */

export const HITL_TTL_MS = 5 * 60_000;

export type PendingStatus = "pending" | "approved" | "rejected" | "expired";

export interface PendingAction {
  actionId: string;
  userId: string;
  toolName: string;
  payload: Record<string, unknown>;
  payloadHash: string;
  nonce: string;
  expiresAt: number;
  signature: string;
  status: PendingStatus;
  auditId: string | null;
  createdAt: number;
  decidedAt?: number;
}

export type GateFailure = "not_found" | "bad_signature" | "wrong_user" | "expired" | "already_used" | "tampered";

export type ConsumeResult = { ok: true; action: PendingAction } | { ok: false; reason: GateFailure; action?: PendingAction };

let devSecret: Buffer | null = null;

/**
 * The signing key. CEREBRO_HITL_SECRET when set. Otherwise it is derived from the app's own signing
 * secret (the one that signs sessions), so production never runs on a key that is written in code.
 * Outside production, with neither available, a random key is made for the life of the process.
 */
function hitlSecret(): Buffer {
  const configured = process.env.CEREBRO_HITL_SECRET?.trim();
  if (configured && configured.length >= 16) return Buffer.from(configured, "utf8");
  try {
    return Buffer.from(signValue("cerebro-hitl-key-v1"), "utf8");
  } catch (error) {
    if (process.env.NODE_ENV === "production") throw error;
    devSecret ??= randomBytes(32);
    return devSecret;
  }
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function hashPayload(payload: Record<string, unknown>): string {
  return createHash("sha256").update(stable(payload)).digest("hex");
}

interface SignedFields {
  actionId: string;
  userId: string;
  toolName: string;
  payloadHash: string;
  expiresAt: number;
  nonce: string;
}

export function signAction(fields: SignedFields): string {
  const message = [fields.actionId, fields.userId, fields.toolName, fields.payloadHash, String(fields.expiresAt), fields.nonce].join("\n");
  return createHmac("sha256", hitlSecret()).update(message).digest("base64url");
}

function sameSignature(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

type Store = Record<string, PendingAction>;

/** Decided or expired records are kept for a day so a replay is answered as "already used", then dropped. */
const KEEP_DECIDED_MS = 24 * 60 * 60_000;

function prune(store: Store, now: number): Store {
  const next: Store = {};
  for (const [id, action] of Object.entries(store)) {
    if (now - action.createdAt < KEEP_DECIDED_MS) next[id] = action;
  }
  return next;
}

export async function createPendingAction(input: {
  userId: string;
  toolName: string;
  payload: Record<string, unknown>;
  auditId: string | null;
  now?: number;
  file?: string;
}): Promise<PendingAction> {
  const now = input.now ?? Date.now();
  const fields: SignedFields = {
    actionId: `hitl_${randomUUID()}`,
    userId: input.userId,
    toolName: input.toolName,
    payloadHash: hashPayload(input.payload),
    expiresAt: now + HITL_TTL_MS,
    nonce: randomBytes(16).toString("hex"),
  };
  const action: PendingAction = {
    ...fields,
    payload: input.payload,
    signature: signAction(fields),
    status: "pending",
    auditId: input.auditId,
    createdAt: now,
  };
  await updateJson<Store, void>(input.file ?? pendingActionsPath(), {}, (store) => ({ next: { ...prune(store, now), [action.actionId]: action }, result: undefined }));
  return action;
}

/**
 * Check an approval or a cancel and, if it is good, mark the action used in the same file update,
 * so two requests with the same token cannot both pass.
 */
export async function consumePendingAction(input: {
  actionId: string;
  signature: string;
  sessionUserId: string;
  decision: "approve" | "reject";
  now?: number;
  file?: string;
}): Promise<ConsumeResult> {
  const now = input.now ?? Date.now();
  return updateJson<Store, ConsumeResult>(input.file ?? pendingActionsPath(), {}, (store) => {
    // Own keys only: an id such as "__proto__" must not find an inherited object.
    const action = typeof input.actionId === "string" && Object.prototype.hasOwnProperty.call(store, input.actionId) ? store[input.actionId] : undefined;
    if (!action) return { next: store, result: { ok: false, reason: "not_found" } };
    const fail = (reason: GateFailure, patch?: Partial<PendingAction>): { next: Store; result: ConsumeResult } => {
      const updated = patch ? { ...action, ...patch } : action;
      return { next: patch ? { ...store, [action.actionId]: updated } : store, result: { ok: false, reason, action: updated } };
    };
    // Signature first: it covers the user, tool, payload hash and expiry as stored.
    const expected = signAction(action);
    if (typeof input.signature !== "string" || !sameSignature(expected, input.signature) || !sameSignature(expected, action.signature)) {
      return fail("bad_signature");
    }
    if (action.userId !== input.sessionUserId) return fail("wrong_user");
    if (action.status !== "pending") return fail("already_used");
    if (now > action.expiresAt) return fail("expired", { status: "expired", decidedAt: now });
    if (hashPayload(action.payload) !== action.payloadHash) return fail("tampered");
    const decided: PendingAction = { ...action, status: input.decision === "approve" ? "approved" : "rejected", decidedAt: now };
    return { next: { ...store, [action.actionId]: decided }, result: { ok: true, action: decided } };
  });
}

export async function readPendingAction(actionId: string, file?: string): Promise<PendingAction | null> {
  const store = await readJson<Store>(file ?? pendingActionsPath(), {});
  return Object.prototype.hasOwnProperty.call(store, actionId) ? store[actionId] : null;
}
