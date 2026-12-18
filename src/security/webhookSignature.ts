import { createHmac, timingSafeEqual } from "node:crypto";

/** HMAC-SHA256 of the raw request body, hex encoded (Razorpay-style signature). */
export function signPayload(rawBody: Buffer | string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

/**
 * Verifies a webhook signature using a constant-time comparison,
 * so attackers cannot guess the signature byte by byte from response timing.
 * Must be computed on the RAW body: re-serialised JSON would not match.
 */
export function isValidSignature(rawBody: Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(signPayload(rawBody, secret), "hex");
  const received = Buffer.from(signature, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
