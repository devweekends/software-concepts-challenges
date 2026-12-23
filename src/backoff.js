// src/backoff.js (challenge 4)
// How long to wait before the next try. Exponential backoff with full jitter: the ceiling doubles
// with each attempt up to a cap, and the wait is a random point below it, so many callers that
// failed together do not all try again at the same moment. A Retry-After from the server wins
// when it asks for longer. random is passed in, so a test can fix it.

/**
 * @param {number} attempt  0 for the first retry, 1 for the second, ...
 * @param {{ baseMs: number, capMs: number, retryAfterSeconds?: number | null }} options
 * @param {() => number} random  a number from 0 up to, not including, 1
 */
export function nextDelayMs(attempt, { baseMs, capMs, retryAfterSeconds = null }, random) {
  // TODO(backoff): the same rule as code exercise 4.7. The ceiling is the smaller of capMs and
  // baseMs times 2 to the power of attempt. The delay is random() times the ceiling. A Retry-After
  // makes the delay at least that many seconds. A negative or non-whole attempt throws a RangeError.
  throw new Error('nextDelayMs is not written yet');
}
