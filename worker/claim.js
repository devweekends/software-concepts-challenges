// worker/claim.js (provided in challenge 7)
// Takes the next job that is waiting, or a running job whose lease has run out (its worker died), and
// gives this worker a lease on it. One SQL statement does it all:
//
//   UPDATE jobs
//      SET status = 'running',
//          lease_expires_at = now() + $1 * interval '1 millisecond',
//          attempts = attempts + 1
//    WHERE id = (SELECT id FROM jobs
//                 WHERE status = 'queued'
//                    OR (status = 'running' AND lease_expires_at < now())
//                 ORDER BY id
//                 LIMIT 1
//                 FOR UPDATE SKIP LOCKED)
//   RETURNING id, generation_id, owner_id, task_id, prompt, attempts, lease_expires_at
//
// The lease is counted by the database clock (now()), so the worker's own clock does not matter.
// FOR UPDATE SKIP LOCKED makes two claims at the same moment take two different jobs. Locks,
// transactions and several workers belong to the Database challenges course: this course runs one
// worker, and you do not need to change this file.
import { query } from '../src/db.js';

/**
 * @typedef {{ id: number, generationId: number, ownerId: number, taskId: number, prompt: string, attempts: number, leaseExpiresAt: Date }} Job
 */

/**
 * @param {number} leaseMs  how long the lease lasts, in milliseconds (30000 in the course)
 * @returns {Promise<Job | null>} the claimed job, or null when there is nothing to do
 */
export async function claimNextJob(leaseMs) {
  const result = await query(
    `UPDATE jobs
        SET status = 'running',
            lease_expires_at = now() + $1 * interval '1 millisecond',
            attempts = attempts + 1
      WHERE id = (SELECT id FROM jobs
                   WHERE status = 'queued'
                      OR (status = 'running' AND lease_expires_at < now())
                   ORDER BY id
                   LIMIT 1
                   FOR UPDATE SKIP LOCKED)
     RETURNING id, generation_id, owner_id, task_id, prompt, attempts, lease_expires_at`,
    [leaseMs],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id, generationId: row.generation_id, ownerId: row.owner_id, taskId: row.task_id,
    prompt: row.prompt, attempts: row.attempts, leaseExpiresAt: row.lease_expires_at,
  };
}
