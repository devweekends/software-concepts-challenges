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
  // TODO(verify): in this order, return { ok: false, reason } for: a missing header ('missing-headers');
  // a timestamp that is not digits only ('bad-timestamp'); a timestamp more than TOLERANCE_SECONDS old
  // ('timestamp-too-old') or ahead ('timestamp-in-future'); a signature that is not
  //   'v1=' + createHmac('sha256', secret).update(`${id}.${timestamp}.`).update(rawBody).digest('hex')
  // ('bad-signature'). Compare with timingSafeEqual, and check the lengths first: it throws when they differ.
  void createHmac; void timingSafeEqual;
  return { ok: false, reason: 'bad-signature' };
}
