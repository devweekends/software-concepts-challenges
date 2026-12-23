// src/repositories/generations.js (provided in challenge 4)
// All the SQL about generations and usage. It hands up plain objects.
import { query } from '../db.js';

const COLUMNS = 'id, task_id, owner_id, status, job_id, text, error, created_at, finished_at';
const fromRow = (row) => ({ id: row.id, taskId: row.task_id, ownerId: row.owner_id, status: row.status, jobId: row.job_id, text: row.text, error: row.error });

/** @param {number} ownerId @param {number} taskId */
export async function insert(ownerId, taskId) {
  const result = await query(`INSERT INTO generations (owner_id, task_id) VALUES ($1, $2) RETURNING ${COLUMNS}`, [ownerId, taskId]);
  return fromRow(result.rows[0]);
}

/** @param {number} ownerId @param {number} id */
export async function findById(ownerId, id) {
  const result = await query(`SELECT ${COLUMNS} FROM generations WHERE owner_id = $1 AND id = $2`, [ownerId, id]);
  return result.rows[0] ? fromRow(result.rows[0]) : null;
}

/**
 * The API accepted the job: remember its id. Only a queued generation moves to sent: the webhook
 * may already have arrived and finished it, and that result must not be overwritten.
 * @param {number} id @param {string} jobId
 */
export async function markSent(id, jobId) {
  await query("UPDATE generations SET status = 'sent', job_id = $2 WHERE id = $1 AND status = 'queued'", [id, jobId]);
}

/** @param {number} id @param {string} error */
export async function markFailed(id, error) {
  await query("UPDATE generations SET status = 'failed', error = $2, finished_at = now() WHERE id = $1", [id, error]);
}

/**
 * The webhook brought the result. Only a generation that is still waiting (queued or sent) is changed.
 * @param {number} id @param {string} jobId @param {string} text
 * @returns {Promise<boolean>} true when a waiting generation was finished
 */
export async function finish(id, jobId, text) {
  const result = await query(
    "UPDATE generations SET status = 'done', text = $3, job_id = COALESCE(job_id, $2), finished_at = now() WHERE id = $1 AND status IN ('queued', 'sent')",
    [id, jobId, text],
  );
  return result.rowCount === 1;
}

/** One row per call that spent credits. @param {number} ownerId @param {number} generationId @param {number} credits */
export async function addUsage(ownerId, generationId, credits) {
  await query('INSERT INTO usage (owner_id, generation_id, credits) VALUES ($1, $2, $3)', [ownerId, generationId, credits]);
}
