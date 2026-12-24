// src/db.js
// One connection pool for the whole app. Only the files that hold SQL import this file: the
// repositories, the usage context (src/usage/) and the worker's store.
import pg from 'pg';

/** @type {pg.Pool | null} */
let pool = null;

function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not set. Node does not read .env by itself: use node --env-file=.env ...');
    }
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  }
  return pool;
}

/**
 * @param {string} text   SQL text with $1, $2 placeholders
 * @param {unknown[]} [params]
 */
export function query(text, params) {
  return getPool().query(text, params);
}

/**
 * Runs several statements as one (challenge 8): either all of them are kept, or none is.
 * fn gets a run(text, params) that works like query(), on one connection, between BEGIN and COMMIT.
 * If fn throws, ROLLBACK undoes every statement it ran. Transactions in depth belong to the
 * Database challenges course; Errand uses this in one place, the worker's checkpoint and its usage record.
 * @template T
 * @param {(run: (text: string, params?: unknown[]) => Promise<pg.QueryResult>) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function inTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn((text, params) => client.query(text, params));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    const old = pool;
    pool = null;
    await old.end();
  }
}
