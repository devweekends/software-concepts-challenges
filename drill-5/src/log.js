// src/log.js
// Structured logs: one JSON line per event, so a person can read them and a program can search them.
// Every line has the time, a level, a message, and the id of the request it belongs to.
//
//   log.info('task created', { layer: 'service', taskId: 7 })
//   {"time":"2026-12-24T09:15:02.481Z","level":"info","msg":"task created","requestId":"r-3f9a1c","layer":"service","taskId":7}
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';

// Holds the request id while one request is handled, so any layer can read it without passing it along.
const context = new AsyncLocalStorage();

// The levels, from the most detail to the least. LOG_LEVEL in .env picks the lowest level that is printed.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

/** Where lines go. Tests swap it to collect lines. @type {(line: string) => void} */
let sink = (line) => process.stdout.write(`${line}\n`);

/** @param {(line: string) => void} fn */
export function setLogSink(fn) { sink = fn; }

/** Runs fn with a new request id. The router calls this once per request. */
export function withRequestId(fn) {
  return context.run({ requestId: `r-${randomBytes(3).toString('hex')}` }, fn);
}

/** The id of the request being handled now, or null outside a request. */
export function currentRequestId() {
  return context.getStore()?.requestId ?? null;
}

/**
 * @param {'debug' | 'info' | 'warn' | 'error'} level
 * @param {string} msg
 * @param {Record<string, unknown>} [fields]
 */
function write(level, msg, fields = {}) {
  const minimum = LEVELS[process.env.LOG_LEVEL ?? 'info'] ?? LEVELS.info;
  if (LEVELS[level] < minimum) return;
  // An Error turns into {} in JSON, so keep its message, code and stack as text.
  const safe = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key,
    value instanceof Error ? { message: value.message, code: /** @type {any} */ (value).code, stack: value.stack } : value]));
  sink(JSON.stringify({ time: new Date().toISOString(), level, msg, requestId: currentRequestId(), ...safe }));
}

export const log = {
  /** @param {string} msg @param {Record<string, unknown>} [fields] */ debug: (msg, fields) => write('debug', msg, fields),
  /** @param {string} msg @param {Record<string, unknown>} [fields] */ info: (msg, fields) => write('info', msg, fields),
  /** @param {string} msg @param {Record<string, unknown>} [fields] */ warn: (msg, fields) => write('warn', msg, fields),
  /** @param {string} msg @param {Record<string, unknown>} [fields] */ error: (msg, fields) => write('error', msg, fields),
};
