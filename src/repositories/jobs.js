// src/repositories/jobs.js (provided in challenge 7)
// Errand's side of the worker: pressing Generate writes a generation and a job for the worker, in one
// statement, so there is never a generation without its job (or a job without its generation).
import { query } from '../db.js';

const fromRow = (row) => ({ id: row.id, taskId: row.task_id, ownerId: row.owner_id, status: row.status, jobId: row.job_id, text: row.text, error: row.error });

/**
 * WITH g AS (INSERT INTO generations ... RETURNING ...), j AS (INSERT INTO jobs ... FROM g RETURNING id)
 * SELECT g.*, j.id FROM g, j
 * @param {number} ownerId @param {number} taskId @param {string} prompt  the task's title
 * @returns {Promise<{ generation: ReturnType<typeof fromRow>, workerJobId: number }>}
 */
export async function insertGenerationWithJob(ownerId, taskId, prompt) {
  const result = await query(
    `WITH g AS (
       INSERT INTO generations (owner_id, task_id) VALUES ($1, $2)
       RETURNING id, task_id, owner_id, status, job_id, text, error
     ), j AS (
       INSERT INTO jobs (generation_id, owner_id, task_id, prompt)
       SELECT g.id, g.owner_id, g.task_id, $3 FROM g
       RETURNING id
     )
     SELECT g.*, j.id AS worker_job_id FROM g, j`,
    [ownerId, taskId, prompt],
  );
  const row = result.rows[0];
  return { generation: fromRow(row), workerJobId: row.worker_job_id };
}
