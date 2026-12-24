// src/usage/translate.js (challenge 8: one function to write, marked TODO(usage))
// The translating layer at the edge of the usage context.
//
// The tasks side and the worker speak their own words: an owner, a generation, creditsCharged. In the
// tasks code a "task" is a to-do item, and one task can be generated many times. The usage context
// counts something else: one billed model call. Its words are an account (who pays), a call (what was
// billed) and credits (how much). This file is the one place where the first words become the second,
// so neither side has to learn the other's words, and a rename on one side changes only this file.
//
// A record is one billed call. A call that spent nothing is not a record.

/** @typedef {{ account: number, call: number | null, credits: number }} UsageRecord */

/**
 * @param {{ ownerId: number, generationId: number | null, creditsCharged: number }} charge
 *   a charge in the tasks side's words: who pressed Generate, which generation it was (null for the
 *   waiting route, which has none), and what the model API said it charged
 * @returns {UsageRecord | null} the record in usage's words, or null when nothing was billed
 */
export function toUsageRecord(charge) {
  if (!Number.isInteger(charge.ownerId)) throw new Error(`a usage record needs an account, not ${charge.ownerId}`);
  if (!Number.isInteger(charge.creditsCharged) || charge.creditsCharged < 0) {
    throw new Error(`credits must be a whole number, 0 or more, not ${charge.creditsCharged}`);
  }
  if (charge.creditsCharged === 0) return null;
  return { account: charge.ownerId, call: charge.generationId ?? null, credits: charge.creditsCharged };
}
