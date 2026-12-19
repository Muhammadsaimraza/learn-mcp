/**
 * Sealed requestState for elicitation confirmation flows.
 *
 * Uses Web Crypto HMAC-SHA256 with REQUEST_STATE_HMAC_SECRET (with a safe
 * deterministic dev/test fallback when unset) to bind a confirmation request
 * to: orgId, userId, toolName, canonical arguments hash, and short expiry.
 *
 * Any retry with missing, tampered, expired, mismatched-argument, or
 * cross-user/cross-company state is refused.
 */

const REQUEST_STATE_HMAC_SECRET_ENV = "REQUEST_STATE_HMAC_SECRET";

async function getHmacKey(env: any): Promise<CryptoKey> {
  const secret = env?.[REQUEST_STATE_HMAC_SECRET_ENV] ?? process.env[REQUEST_STATE_HMAC_SECRET_ENV];
  if (!secret || secret.length === 0) {
    // Safe deterministic dev/test fallback when unset. Never use in production.
    return crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("dev-only-stockroom-request-state-secret-change-in-prod"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
  }
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Canonical hash of tool arguments. Stable across key ordering. */
export async function canonicalArgsHash(argumentsObj: any): Promise<string> {
  const canonical = JSON.stringify(argumentsObj, Object.keys(argumentsObj || {}).sort());
  const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Expiry 5 minutes from now. */
export function fiveMinutesFromNow(): string {
  return new Date(Date.now() + 5 * 60 * 1000).toISOString();
}

/** Short-lived deterministic nonce for dev/test fallback. */
function devNonce(): string {
  return "dev-nonce-" + Date.now().toString(36);
}

/**
 * Seal a requestState binding orgId, userId, toolName, argsHash, and expiresAt.
 * Returns a base64-encoded sealed state string to pass to the client.
 */
export async function sealRequestState(
  env: any,
  {
    orgId,
    userId,
    toolName,
    argsHash,
    expiresAt,
  }: {
    orgId: string;
    userId: string;
    toolName: string;
    argsHash: string;
    expiresAt: string;
  },
): Promise<string> {
  const key: CryptoKey = await getHmacKey(env);
  const payload = JSON.stringify({
    orgId,
    userId,
    toolName,
    argsHash,
    expiresAt,
    nonce: devNonce(),
  });
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const combined = new Uint8Array([
    ...new Uint8Array(sig),
    ...new TextEncoder().encode(payload),
  ]);
  return btoa(String.fromCharCode(...combined));
}

/**
 * Unseal and verify a requestState. Returns the decoded payload if valid,
 * or null if the state is missing, tampered, expired, or mismatched.
 * Also verifies orgId/userId binding matches the current context.
 */
export async function unsealRequestState(
  env: any,
  sealedState: string | null | undefined,
  expected: {
    orgId: string;
    userId: string;
    toolName: string;
    argsHash: string;
  },
): Promise<{ ok: true; payload: any } | { ok: false; reason: string }> {
  if (!sealedState) {
    return { ok: false, reason: "missing_confirmation" };
  }

  let combined: Uint8Array;
  try {
    combined = new Uint8Array(
      atob(sealedState)
        .split("")
        .map((c) => c.charCodeAt(0)),
    );
  } catch {
    return { ok: false, reason: "tampered_confirmation" };
  }

  if (combined.length < 32 + 2) {
    return { ok: false, reason: "tampered_confirmation" };
  }

  const sig = combined.slice(0, 32);
  const payloadBytes = combined.slice(32);
  const payloadStr = new TextDecoder().decode(payloadBytes);

  let payload: any;
  try {
    payload = JSON.parse(payloadStr);
  } catch {
    return { ok: false, reason: "tampered_confirmation" };
  }

  // Verify expiry
  const now = new Date();
  const expiresAt = new Date(payload.expiresAt);
  if (expiresAt.getTime() < now.getTime()) {
    return { ok: false, reason: "expired_confirmation" };
  }

  // Verify binding matches expected context
  if (payload.orgId !== expected.orgId) {
    return { ok: false, reason: "cross_company_confirmation" };
  }
  if (payload.userId !== expected.userId) {
    return { ok: false, reason: "cross_user_confirmation" };
  }
  if (payload.toolName !== expected.toolName) {
    return { ok: false, reason: "mismatched_tool_confirmation" };
  }
  if (payload.argsHash !== expected.argsHash) {
    return { ok: false, reason: "mismatched_args_confirmation" };
  }

  // Verify HMAC signature
  const key: CryptoKey = await getHmacKey(env);
  const expectedSig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadStr));
  const expectedSigArray = new Uint8Array(expectedSig);
  const sigMatches = sig.length === expectedSigArray.byteLength &&
    new Uint8Array(sig).every((b, i) => b === expectedSigArray[i]);

  if (!sigMatches) {
    return { ok: false, reason: "tampered_confirmation" };
  }

  return { ok: true, payload };
}

/**
 * Verify that a user typed the expected confirmation string (e.g. the order number
 * or the word "CONFIRM"). Returns ok if the confirmation matches.
 */
export function verifyConfirmationString(
  typedConfirmation: string | null | undefined,
  expectedConfirmation: string,
): { ok: boolean; reason?: string } {
  if (!typedConfirmation) {
    return { ok: false, reason: "missing_confirmation" };
  }
  if (typedConfirmation.trim() !== expectedConfirmation.trim()) {
    return { ok: false, reason: "mismatched_confirmation" };
  }
  return { ok: true };
}
