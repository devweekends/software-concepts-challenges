// src/usage/records.js (provided in challenge 8)
// All the SQL about usage. From challenge 8 no other app file (src/, worker/, worker.js) reads or writes the
// usage table. Tests and tools still read it to check results.
//
// The table is the one challenge 4 made: usage (id, owner_id, generation_id, credits, created_at).
// Its column names are the tasks side's words. Renaming them would break every file that still uses
// them (tests, the kill test), so the table keeps them, and this file speaks usage's words instead:
//   owner_id       is the account that pays
//   generation_id  is the call: the generation the credits were spent on (empty for the waiting route)
//   one row        is one record: one billed model call
import { query } from '../db.js';

/**
 * Writes one record.
 *   INSERT INTO usage (owner_id, generation_id, credits) VALUES ($1, $2, $3)
 * @param {{ account: number, call: number | null, credits: number }} record
 * @param {(text: string, params?: unknown[]) => Promise<unknown>} [run]  query() by default; inTransaction
 *   hands in its own, so the record is kept or dropped together with the caller's other statements
 */
export async function insertRecord(record, run = query) {
  await run('INSERT INTO usage (owner_id, generation_id, credits) VALUES ($1, $2, $3)', [record.account, record.call, record.credits]);
}

/**
 * The credits and the number of records of one account between two moments (from included, to not).
 *   SELECT COALESCE(sum(credits), 0), count(*) FROM usage
 *    WHERE owner_id = $1 AND created_at >= $2 AND created_at < $3
 * The index on usage (owner_id, created_at) from challenge 5 makes this quick.
 * @param {number} account @param {Date} from @param {Date} to
 * @returns {Promise<{ credits: number, records: number }>}
 */
export async function totalBetween(account, from, to) {
  const result = await query(
    `SELECT COALESCE(sum(credits), 0)::int AS credits, count(*)::int AS records
       FROM usage WHERE owner_id = $1 AND created_at >= $2 AND created_at < $3`,
    [account, from, to],
  );
  return { credits: result.rows[0].credits, records: result.rows[0].records };
}
