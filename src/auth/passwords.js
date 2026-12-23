// src/auth/passwords.js (challenge 5: two functions to write, marked TODO(auth))
// Stores passwords as slow, salted hashes, and checks a password against a stored hash.
// Errand never stores a password, and never logs one.
//
// A stored hash looks like this (the same format as the user in migration 001):
//   $scrypt$N=131072,r=8,p=1$<salt, base64>$<hash, base64>
// The cost (N, r, p) and the salt are stored with the hash, so a hash made with an older cost
// still checks after the cost changes.
//
// The cost: N=131072 (2^17), r=8, p=1, the OWASP minimum for scrypt. PASSWORD_SCRYPT_N changes N;
// only tests set it (to 16384) so that a test run stays fast. A library such as argon2 (argon2id)
// is the other good choice; node:crypto's scrypt needs no install.
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = /** @type {(password: string, salt: Buffer, keylen: number, options: object) => Promise<Buffer>} */ (promisify(scrypt));

export const KEY_LENGTH = 64;
export const SALT_BYTES = 16;
const R = 8;
const P = 1;

/** The cost N for new hashes, read at each call. */
export function scryptCost() {
  return Number(process.env.PASSWORD_SCRYPT_N ?? 131072);
}

// scrypt needs about 128 * N * r bytes of memory (128 MiB at N=131072). Node refuses anything over
// 32 MiB unless maxmem is raised, so it is set to twice what the cost needs.
const maxmemFor = (N, r) => 256 * N * r;

/** @param {{ N: number, r: number, p: number, salt: Buffer, hash: Buffer }} parts */
export function formatHash({ N, r, p, salt, hash }) {
  return `$scrypt$N=${N},r=${r},p=${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

/**
 * @param {string} stored
 * @returns {{ N: number, r: number, p: number, salt: Buffer, hash: Buffer } | null}
 */
export function parseHash(stored) {
  const match = /^\$scrypt\$N=([0-9]+),r=([0-9]+),p=([0-9]+)\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)$/.exec(String(stored));
  if (!match) return null;
  const [N, r, p] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // A stored string decides how much work a check does, so refuse costs no one would choose.
  if (N < 1024 || N > 2 ** 20 || r < 1 || r > 32 || p < 1 || p > 16) return null;
  return { N, r, p, salt: Buffer.from(match[4], 'base64'), hash: Buffer.from(match[5], 'base64') };
}

/**
 * @param {string} password  exactly as the person typed it: never trimmed or changed
 * @returns {Promise<string>} the string to store
 */
export async function hashPassword(password) {
  // TODO(auth): make a new random salt of SALT_BYTES bytes (randomBytes), then
  //   const hash = await scryptAsync(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: maxmemFor(N, R) });
  // with N = scryptCost(), and return formatHash({ N, r: R, p: P, salt, hash }).
  // Hash the password exactly as it came: do not trim it or change it in any way.
  void randomBytes; void scryptAsync; void maxmemFor;
  throw new Error('hashPassword is not written yet (TODO(auth) in src/auth/passwords.js)');
}

/**
 * @param {string} password  exactly as the person typed it
 * @param {string} stored    a string made by hashPassword
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, stored) {
  // TODO(auth): read the cost, the salt and the hash from the stored string with parseHash(stored)
  // (null: return false). Hash the password again with that salt and that cost (N, r, p, and
  // maxmemFor(N, r)), as long as the stored hash. Compare the two with timingSafeEqual, which takes as
  // long for a wrong first byte as for a wrong last one. It throws when the lengths differ: check first.
  void timingSafeEqual; void password; void stored;
  return false;
}
