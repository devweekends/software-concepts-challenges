// src/repositories/deliveries.js (provided in challenge 4)
// Remembers which webhook deliveries Errand has already handled.
import { query } from '../db.js';

/**
 * Inserts the delivery id. ON CONFLICT DO NOTHING means a repeated id inserts no row
 * (it needs the PRIMARY KEY on delivery_id from migration 003). rowCount says which it was.
 *   INSERT INTO webhook_deliveries (delivery_id) VALUES ($1) ON CONFLICT (delivery_id) DO NOTHING
 * @param {string} deliveryId
 * @returns {Promise<boolean>} true the first time, false for a repeat
 */
export async function recordDelivery(deliveryId) {
  const result = await query(
    'INSERT INTO webhook_deliveries (delivery_id) VALUES ($1) ON CONFLICT (delivery_id) DO NOTHING',
    [deliveryId],
  );
  return result.rowCount === 1;
}

/**
 * Takes the mark away again, when handling the delivery failed after it was recorded. Without this, the
 * sender's retry would look like a repeat and be ignored, and the result would be lost.
 * @param {string} deliveryId
 */
export async function forgetDelivery(deliveryId) {
  await query('DELETE FROM webhook_deliveries WHERE delivery_id = $1', [deliveryId]);
}
