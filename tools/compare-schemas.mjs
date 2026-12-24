// tools/compare-schemas.mjs (provided in challenge 8)
// Is this change breaking? Compares two versions of a schema with the course's rules (module 8.5):
//   node tools/compare-schemas.mjs contracts/usage-v1.json <the new version> response
//   node tools/compare-schemas.mjs <old> <new> request
// A file may be a schema, or a contract file such as contracts/usage-v1.json (then its response.schema
// or request.schema is used). The schema subset: type, required, properties (also inside a property) and enum.
//
// The rules (built from Google AIP-180, but simpler, and looser in places: AIP-180 forbids some removals
// that these rules call risky; sorted as in module 8.3):
//   response: a removed property, a changed type, or a required property becoming optional is breaking;
//             an added enum value is risky; a new property, a removed enum value or an optional
//             property becoming required is safe.
//   request:  a new required property, an optional property becoming required, a changed type, or a
//             removed enum value is breaking; a removed property is risky; a new optional property,
//             an added enum value or a required property becoming optional is safe.
// Safe changes are not listed. Both lists are sorted by path, then by change.

/**
 * @param {object} oldSchema @param {object} newSchema @param {'request' | 'response'} direction
 * @returns {{ breaking: { path: string, change: string }[], risky: { path: string, change: string }[] }}
 */
export function compareSchemas(oldSchema, newSchema, direction) {
  const response = direction === 'response';
  const breaking = [];
  const risky = [];
  function walk(before, after, path) {
    if (before.type !== after.type) {
      breaking.push({ path: path + '.type', change: 'type changed from ' + before.type + ' to ' + after.type });
      return;
    }
    if (before.enum && after.enum) {
      for (const value of after.enum) {
        if (!before.enum.includes(value) && response) risky.push({ path: path + '.enum', change: 'value added: ' + value });
      }
      for (const value of before.enum) {
        if (!after.enum.includes(value) && !response) breaking.push({ path: path + '.enum', change: 'value removed: ' + value });
      }
    }
    const beforeProps = before.properties || {};
    const afterProps = after.properties || {};
    const wasRequired = before.required || [];
    const isRequired = after.required || [];
    for (const name of Object.keys(beforeProps)) {
      const at = path + '.properties.' + name;
      if (!(name in afterProps)) {
        (response ? breaking : risky).push({ path: at, change: 'removed' });
        continue;
      }
      if (response && wasRequired.includes(name) && !isRequired.includes(name)) breaking.push({ path: at, change: 'required to optional' });
      if (!response && !wasRequired.includes(name) && isRequired.includes(name)) breaking.push({ path: at, change: 'optional to required' });
      walk(beforeProps[name], afterProps[name], at);
    }
    for (const name of Object.keys(afterProps)) {
      if (!(name in beforeProps) && !response && isRequired.includes(name)) breaking.push({ path: path + '.properties.' + name, change: 'added as required' });
    }
  }
  walk(oldSchema, newSchema, '$');
  const order = (a, b) => (a.path === b.path ? (a.change < b.change ? -1 : 1) : (a.path < b.path ? -1 : 1));
  return { breaking: breaking.sort(order), risky: risky.sort(order) };
}

if (process.argv[1] && process.argv[1].replaceAll('\\', '/').endsWith('tools/compare-schemas.mjs')) {
  const { readFileSync } = await import('node:fs');
  const [oldFile, newFile, direction = 'response'] = process.argv.slice(2);
  if (!oldFile || !newFile || !['request', 'response'].includes(direction)) {
    console.error('Usage: node tools/compare-schemas.mjs <old file> <new file> [response|request]');
    process.exit(1);
  }
  const schemaIn = (file) => {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    return doc[direction] && doc[direction].schema ? doc[direction].schema : doc;
  };
  const result = compareSchemas(schemaIn(oldFile), schemaIn(newFile), direction);
  console.log(`Comparing ${oldFile} with ${newFile}, as a ${direction}`);
  for (const item of result.breaking) console.log(`BREAKING ${item.path}: ${item.change}`);
  for (const item of result.risky) console.log(`RISKY    ${item.path}: ${item.change}`);
  if (result.breaking.length > 0) console.log(`RESULT: ${result.breaking.length} breaking, ${result.risky.length} risky. A breaking change needs a new version.`);
  else if (result.risky.length > 0) console.log(`RESULT: nothing breaking, ${result.risky.length} risky. Ask the consumers first.`);
  else console.log('RESULT: nothing breaking or risky.');
  process.exitCode = result.breaking.length > 0 ? 1 : 0;
}
