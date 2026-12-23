// src/services/profile.js
// Service: who is the user? Until challenge 5 there is one local user and no sign-in;
// from challenge 5 the controller passes the signed-in user's id.
import * as users from '../repositories/users.js';

export const LOCAL_USER_ID = 1;

/**
 * @param {number} [userId]  the signed-in user (challenge 5); the local user before that
 * @returns {Promise<import('../shapes/user-model.js').User | null>} the domain model of the user
 */
export function getProfile(userId = LOCAL_USER_ID) {
  return users.findById(userId);
}
