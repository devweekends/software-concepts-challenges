// worker/store.js (provided in challenge 7)
// All the SQL the worker needs, besides the claim. It hands up plain values. Each function that changes
// a job also says which attempt it belongs to (the claim counts attempts up by one), so a worker that
// lost its job to a new claim cannot change it any more.
import { query } from '../src/db.js';

/**
 * Pushes the lease forward while a step runs.
 *   UPDATE jobs SET lease_expires_at = now() + $3 * interval '1 millisecond'
 *    WHERE id = $1 AND attempts = $2 AND status = 'running'
 * @param {{ id: number, attempts: number }} job @param {number} leaseMs
 * @returns {Promise<boolean>} false when the job is no longer this worker's: cancelled, or claimed again
 */
export async function renewLease(job, leaseMs) {
  const result = await query(
    `UPDATE jobs SET lease_expires_at = now() + $3 * interval '1 millisecond'
      WHERE id = $1 AND attempts = $2 AND status = 'running'`,
    [job.id, job.attempts, leaseMs],
  );
  return result.rowCount === 1;
}

/**
 * The checkpoints of a job: { generate: { answerId, text, creditsCharged } } for each recorded step.
 *   SELECT step, result FROM job_steps WHERE job_id = $1
 * @param {number} jobId @returns {Promise<Record<string, any>>}
 */
export async function readSteps(jobId) {
  const result = await query('SELECT step, result FROM job_steps WHERE job_id = $1', [jobId]);
  return Object.fromEntries(result.rows.map((row) => [row.step, row.result]));
}

/**
 * Records a finished step and, in the same statement, the credits it spent. A step that is already
 * recorded is left as it is, and then no usage row is added either.
 *   WITH s AS (INSERT INTO job_steps (job_id, step, result) VALUES ($1, $2, $3)
 *              ON CONFLICT (job_id, step) DO NOTHING RETURNING job_id)
 *   INSERT INTO usage (owner_id, generation_id, credits) SELECT $4, $5, $6 FROM s WHERE $6 > 0
 * @param {{ id: number, ownerId: number, generationId: number }} job
 * @param {string} step @param {unknown} result @param {number} credits
 */
export async function recordStep(job, step, result, credits) {
  await query(
    `WITH s AS (
       INSERT INTO job_steps (job_id, step, result) VALUES ($1, $2, $3)
       ON CONFLICT (job_id, step) DO NOTHING
       RETURNING job_id
     )
     INSERT INTO usage (owner_id, generation_id, credits)
     SELECT $4, $5, $6 FROM s WHERE $6 > 0`,
    [job.id, step, JSON.stringify(result), job.ownerId, job.generationId, credits],
  );
}

/**
 * Every step is recorded: the job is done, and its generation gets the text, in one statement.
 * @param {{ id: number, attempts: number }} job @param {string} text
 * @returns {Promise<boolean>} false when the job was not this worker's any more
 */
export async function finishJob(job, text) {
  const result = await query(
    `WITH j AS (
       UPDATE jobs SET status = 'done', lease_expires_at = NULL, finished_at = now()
        WHERE id = $1 AND attempts = $2 AND status = 'running'
       RETURNING generation_id
     )
     UPDATE generations g SET status = 'done', text = $3, finished_at = now()
       FROM j WHERE g.id = j.generation_id
     RETURNING g.id`,
    [job.id, job.attempts, text],
  );
  return result.rowCount === 1;
}

/**
 * A check refused the job, or a step failed for good: the job ends with a reason, and its generation
 * fails with the same words.
 * @param {{ id: number, attempts: number }} job @param {'failed' | 'cancelled'} status @param {string} reason
 */
export async function endJob(job, status, reason) {
  await query(
    `WITH j AS (
       UPDATE jobs SET status = $3, reason = $4, lease_expires_at = NULL, finished_at = now()
        WHERE id = $1 AND attempts = $2 AND status = 'running'
       RETURNING generation_id
     )
     UPDATE generations g SET status = 'failed', error = $4, finished_at = now()
       FROM j WHERE g.id = j.generation_id`,
    [job.id, job.attempts, status, reason],
  );
}

/**
 * Gives a job back without finishing it (the worker is stopping): it waits again, and the next start
 * goes on from its last recorded step.
 * @param {{ id: number, attempts: number }} job
 */
export async function releaseJob(job) {
  await query(
    `UPDATE jobs SET status = 'queued', lease_expires_at = NULL
      WHERE id = $1 AND attempts = $2 AND status = 'running'`,
    [job.id, job.attempts],
  );
}

/**
 * What the state check needs: the job's status now, and its task's status (null when it was deleted).
 * @param {number} jobId @returns {Promise<{ jobStatus: string, taskStatus: string | null } | null>}
 */
export async function readJobState(jobId) {
  const result = await query(
    `SELECT j.status AS job_status, t.status AS task_status
       FROM jobs j LEFT JOIN tasks t ON t.id = j.task_id
      WHERE j.id = $1`,
    [jobId],
  );
  const row = result.rows[0];
  return row ? { jobStatus: row.job_status, taskStatus: row.task_status } : null;
}

/**
 * What the sign-in check needs.
 *   liveSession:  SELECT EXISTS (SELECT 1 FROM sessions WHERE user_id = $1 AND expires_at > now())
 *   providerUser: SELECT EXISTS (SELECT 1 FROM provider_tokens WHERE user_id = $1)
 * @param {number} userId @returns {Promise<{ liveSession: boolean, providerUser: boolean }>}
 */
export async function readSignIn(userId) {
  const result = await query(
    `SELECT EXISTS (SELECT 1 FROM sessions WHERE user_id = $1 AND expires_at > now()) AS live_session,
            EXISTS (SELECT 1 FROM provider_tokens WHERE user_id = $1) AS provider_user`,
    [userId],
  );
  return { liveSession: result.rows[0].live_session, providerUser: result.rows[0].provider_user };
}

/** node worker.js stop: UPDATE worker_control SET stop_requested_at = now() */
export async function requestStop() {
  await query('UPDATE worker_control SET stop_requested_at = now()');
}

/** A new start forgets an old stop request: UPDATE worker_control SET stop_requested_at = NULL */
export async function clearStopRequest() {
  await query('UPDATE worker_control SET stop_requested_at = NULL');
}

/** @returns {Promise<boolean>} SELECT stop_requested_at IS NOT NULL FROM worker_control */
export async function stopRequested() {
  const result = await query('SELECT stop_requested_at IS NOT NULL AS stop FROM worker_control');
  return result.rows[0]?.stop === true;
}

/**
 * node worker.js cancel <job id>: the user no longer wants the job. A running job is noticed by its
 * worker at the next lease renewal, which then aborts the call.
 * @param {number} jobId @returns {Promise<boolean>} false when the job had already ended
 */
export async function cancelJob(jobId) {
  const result = await query(
    `WITH j AS (
       UPDATE jobs SET status = 'cancelled', reason = 'cancelled by the user', lease_expires_at = NULL, finished_at = now()
        WHERE id = $1 AND status IN ('queued', 'running')
       RETURNING generation_id
     )
     UPDATE generations g SET status = 'failed', error = 'cancelled by the user', finished_at = now()
       FROM j WHERE g.id = j.generation_id
     RETURNING g.id`,
    [jobId],
  );
  return result.rowCount === 1;
}

/** For node worker.js status: how many jobs are in each state. @returns {Promise<Record<string, number>>} */
export async function countJobs() {
  const result = await query('SELECT status, count(*)::int AS n FROM jobs GROUP BY status ORDER BY status');
  return Object.fromEntries(result.rows.map((row) => [row.status, row.n]));
}
