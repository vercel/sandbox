import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import type { VercelCredentials } from "./types.js";

const VERSION = "v1";

interface AccessTokenPayload {
  sid: string;
  cred?: VercelCredentials;
}

function deriveKey(secret: string): Buffer {
  return createHash("sha256")
    .update(`e2b-envd-access-token:${secret}`)
    .digest();
}

/**
 * Builds the `envdAccessToken` returned to E2B clients. Requests to a
 * sandbox's envd endpoints carry it in `X-Access-Token` and, unlike control
 * plane requests, carry no API key, so the token is self-contained: it is
 * encrypted and authenticated with the handler's secret, bound to one
 * sandbox, and carries the Vercel credentials to act with (if any).
 */
export function sealAccessToken(
  secret: string,
  sandboxId: string,
  credentials: VercelCredentials | undefined,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), iv);
  cipher.setAAD(Buffer.from(VERSION));
  const payload: AccessTokenPayload = { sid: sandboxId, cred: credentials };
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  return `${VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url")}`;
}

/**
 * Returns the credentials sealed in `token` when it is valid for
 * `sandboxId`, or null otherwise.
 */
export function openAccessToken(
  secret: string,
  sandboxId: string,
  token: string,
): { credentials: VercelCredentials | undefined } | null {
  const [version, encoded] = token.split(".", 2);
  if (version !== VERSION || !encoded) return null;
  const raw = Buffer.from(encoded, "base64url");
  if (raw.length < 29) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      deriveKey(secret),
      raw.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from(VERSION));
    decipher.setAuthTag(raw.subarray(12, 28));
    const plaintext = Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
    const payload = JSON.parse(plaintext) as AccessTokenPayload;
    if (payload.sid !== sandboxId) return null;
    return { credentials: payload.cred };
  } catch {
    return null;
  }
}
