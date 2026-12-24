// Checks challenge 10, part 1. Run it from the project folder:
//   node --test challenges/challenge-10-capstone/part-1-plan-and-contract/verify.mjs
// It needs no database: it reads PLAN.md, your contract file, test/feature/ and your Git history
// (../plan-history.mjs says how).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compareSchemas } from '../../../tools/compare-schemas.mjs';
import { planHistory, PLAN, EXAMPLE, PLACEHOLDERS } from '../plan-history.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));

/** A text file as a string, whether it was saved as UTF-8 or UTF-16 (PowerShell 5.1's > writes UTF-16). */
function readText(path) {
  let bytes;
  try { bytes = readFileSync(`${root}${path}`); } catch { return ''; }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

/** The lines of one "## " section of a Markdown file. */
function section(text, heading) {
  const start = text.indexOf(`## ${heading}`);
  if (start < 0) return '';
  const rest = text.slice(start + 3);
  const end = rest.indexOf('\n## ');
  return end < 0 ? rest : rest.slice(0, end);
}

/**
 * The schema subset of module 8 (tools/compare-schemas.mjs): type, required, properties and enum, nothing else.
 * Returns the problems, with the path of each.
 */
export function schemaProblems(schema, path = '$') {
  const problems = [];
  if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) return [`${path}: a schema must be an object`];
  // A note for people ($comment, description) changes nothing, so it may be there.
  for (const key of Object.keys(schema)) if (!['type', 'required', 'properties', 'enum', '$comment', 'description'].includes(key)) problems.push(`${path}: "${key}" is not in the course's subset (type, required, properties, enum)`);
  const TYPES = ['object', 'array', 'string', 'number', 'boolean', 'null'];
  if (!TYPES.includes(schema.type)) problems.push(`${path}: type must be one of ${TYPES.join(', ')}`);
  if (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length === 0)) problems.push(`${path}: enum must be a list of values`);
  if (schema.properties !== undefined) {
    if (schema.type !== 'object') problems.push(`${path}: only an object has properties`);
    for (const [name, inner] of Object.entries(schema.properties)) problems.push(...schemaProblems(inner, `${path}.${name}`));
  }
  if (schema.required !== undefined) {
    if (!Array.isArray(schema.required)) problems.push(`${path}: required must be a list of names`);
    else for (const name of schema.required) if (!(name in (schema.properties ?? {}))) problems.push(`${path}: "${name}" is required but not in properties`);
  }
  return problems;
}

test('PLAN.md is filled in', () => {
  const plan = readText(PLAN);
  assert.ok(plan.length > 0, `${PLAN} is missing`);
  const left = PLACEHOLDERS.filter((mark) => plan.includes(mark));
  assert.deepEqual(left, [], `PLAN.md still has lines in angle brackets (${left.join(', ')}). Write your plan (README step 2).`);
});

test('PLAN.md names at least three different modules from 1 to 9', () => {
  const rows = section(readText(PLAN), 'The three modules').split('\n')
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 4 && /^[1-9]$/.test(cells[1]));
  const modules = [...new Set(rows.map((cells) => cells[1]))];
  assert.ok(modules.length >= 3, `the table "The three modules it touches" names ${modules.length} module(s) (${modules.join(', ') || 'none'}). Name three, by number, in the first column.`);
});

test('the contract file named in PLAN.md exists and keeps to the rules of module 8', () => {
  const named = /^Contract file:[^\n]*?(contracts\/[\w./-]+\.json)/m.exec(readText(PLAN))?.[1];
  assert.ok(named, 'PLAN.md names no contract file. Write its path on the line "Contract file:", such as contracts/shared-lists-v1.json.');
  assert.ok(existsSync(`${root}${named}`), `${named} is named in PLAN.md but does not exist. Write it (README step 3).`);
  let contract;
  try { contract = JSON.parse(readText(named)); } catch (err) { assert.fail(`${named} is not valid JSON: ${err.message}`); }
  assert.ok(typeof contract.name === 'string' && Number.isInteger(contract.version), `${named} needs a name and a whole-number version, as contracts/usage-v1.json has`);
  assert.ok(contract.response?.schema, `${named} has no response.schema: the answer it promises`);
  const problems = [];
  for (const direction of ['request', 'response']) {
    if (contract[direction]?.schema) problems.push(...schemaProblems(contract[direction].schema, `${direction}.schema`));
  }
  assert.deepEqual(problems, [], `${named} does not keep to the subset of module 8:\n${problems.join('\n')}`);
  // The comparison tool of challenge 8 reads it: compared with itself, nothing is breaking.
  const same = compareSchemas(contract.response.schema, contract.response.schema, 'response');
  assert.deepEqual(same.breaking, []);
});

test('test/feature/ holds a test file of yours', () => {
  const files = existsSync(`${root}test/feature`)
    ? readdirSync(`${root}test/feature`, { recursive: true }).map(String).map((name) => `test/feature/${name.replaceAll('\\', '/')}`)
    : [];
  const own = files.filter((file) => /\.test\.m?js$/.test(file) && file !== EXAMPLE);
  assert.ok(own.length > 0, 'test/feature/ has no test file of yours yet (the example does not count). Write your tests (README step 4).');
});

test('Git shows the plan and a feature test committed before any change under src/ (best effort)', () => {
  const { problems } = planHistory(root);
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('results.md has no placeholder left', () => {
  const results = readText('challenges/challenge-10-capstone/part-1-plan-and-contract/results.md');
  assert.ok(results.length > 0, 'results.md is missing');
  assert.ok(!results.includes('<paste here>'), 'results.md still has a <paste here> line.');
  assert.ok(!results.includes('<write here>'), 'results.md still has a <write here> line.');
});
