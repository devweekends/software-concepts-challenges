// src/webhooks/verify.js (challenge 4)
// Checks that a webhook really came from the practice API, and is fresh.
// The API signs the text  id.timestamp.body  with HMAC-SHA256 and the shared secret, and sends
// the result as  webhook-signature: v1=<hex>. The body must be the exact bytes that arrived:
// parse it and print it again, and one changed space breaks the signature.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const TOLERANCE_SECONDS = 300;

/**
 * @param {{ id: string | undefined, timestamp: string | undefined, signature: string | undefined,
 *   rawBody: Buffer, secret: string, nowSeconds: number }} input
 * @returns {{ ok: true } | { ok: false, reason: 'missing-headers' | 'bad-timestamp' | 'timestamp-too-old' | 'timestamp-in-future' | 'bad-signature' }}
 */
export function verifyWebhook({ id, timestamp, signature, rawBody, secret, nowSeconds }) {
  if (!id || !timestamp || !signature) return { ok: false, reason: 'missing-headers' };
  if (!/^[0-9]+$/.test(timestamp)) return { ok: false, reason: 'bad-timestamp' };
  const age = nowSeconds - Number(timestamp);
  if (age > TOLERANCE_SECONDS) return { ok: false, reason: 'timestamp-too-old' };
  if (age < -TOLERANCE_SECONDS) return { ok: false, reason: 'timestamp-in-future' };

  const expected = Buffer.from(`v1=${createHmac('sha256', secret).update(`${id}.${timestamp}.`).update(rawBody).digest('hex')}`);
  const given = Buffer.from(signature);
  // timingSafeEqual throws when the lengths differ, so check the length first.
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad-signature' };
  return { ok: true };
}
