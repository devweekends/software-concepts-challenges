// src/services/search.js (challenge 9)
// Service: the rules of a search. It knows nothing about HTTP and nothing about SQL.
import * as search from '../repositories/search.js';

/** The three searches, in the order the challenge adds them. */
export const MODES = ['plain', 'typo', 'words'];

// TODO(search) step 5: your threshold for the typo search, a number from 0 to 1.
// The typo search keeps a title when a word in it scores at least this much against the text
// (word_similarity). pg_trgm's own default is 0.6. Lower lets in more typos, and more wrong matches.
// Choose it from what you measured in step 5, then write the number and your reason in results.md.
export const TYPO_THRESHOLD = null;

// A longer search is refused rather than sent to the database.
const MAX_LENGTH = 200;

/**
 * @typedef {{ ok: true, tasks: import('../shapes/task-model.js').Task[] }
 *   | { ok: false, errors: string[] }} SearchResult
 */

/**
 * @param {number} ownerId  the signed-in user: a search never looks at anyone else's tasks
 * @param {{ q: string, mode?: string | null }} request  what the person typed, and which search
 * @returns {Promise<SearchResult>}
 */
export async function searchTasks(ownerId, { q, mode }) {
  const text = q.trim();
  const chosen = mode || 'plain';
  const errors = [];
  if (!MODES.includes(chosen)) errors.push('mode must be plain, typo or words');
  if (text.length === 0) errors.push('q must not be empty');
  if (text.length > MAX_LENGTH) errors.push(`q must be at most ${MAX_LENGTH} characters`);
  if (errors.length > 0) return { ok: false, errors };

  if (chosen === 'typo') {
    if (typeof TYPO_THRESHOLD !== 'number') throw new Error('TODO(search): choose TYPO_THRESHOLD in src/services/search.js (README step 5)');
    return { ok: true, tasks: await search.searchTypo(ownerId, text, TYPO_THRESHOLD) };
  }
  if (chosen === 'words') return { ok: true, tasks: await search.searchWords(ownerId, text) };
  return { ok: true, tasks: await search.searchPlain(ownerId, text) };
}
