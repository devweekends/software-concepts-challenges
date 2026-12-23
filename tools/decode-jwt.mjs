// tools/decode-jwt.mjs (challenge 6)
// Shows what is inside a JWT: its header and its claims. It only DECODES (base64url to JSON); it does
// NOT check the signature, so never trust what it prints. Errand's checks are in openid-client.
//   node tools/decode-jwt.mjs            the newest ID token Errand stored (table provider_tokens)
//   node tools/decode-jwt.mjs access     the newest access token instead
//   node tools/decode-jwt.mjs <token>    a token you paste
import pg from 'pg';

try { process.loadEnvFile('.env'); } catch { /* no .env file: DATABASE_URL may already be set */ }

const arg = process.argv[2] ?? 'id';
let token = arg;
if (arg === 'id' || arg === 'access') {
  if (!process.env.DATABASE_URL) {
    console.error('FAILED: DATABASE_URL is not set. Make your .env file first: Copy-Item .env.example .env');
    process.exit(1);
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const column = arg === 'id' ? 'id_token' : 'access_token';
  const row = (await db.query(`SELECT ${column} AS token FROM provider_tokens ORDER BY updated_at DESC LIMIT 1`)).rows[0];
  await db.end();
  if (!row) {
    console.error('No tokens yet: sign in with the provider first.');
    process.exit(1);
  }
  token = row.token;
}

const parts = token.split('.');
if (parts.length !== 3) {
  console.error(`FAILED: a JWT has three parts joined by dots; this has ${parts.length}.`);
  process.exit(1);
}
const [header, claims] = parts.slice(0, 2).map((part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')));
console.log('header:', JSON.stringify(header, null, 2));
console.log('claims:', JSON.stringify(claims, null, 2));
// iat, nbf and exp are seconds since 1970-01-01 UTC (not milliseconds).
for (const name of ['iat', 'nbf', 'exp']) {
  if (typeof claims[name] === 'number') console.log(`${name} ${claims[name]} is ${new Date(claims[name] * 1000).toISOString()}`);
}
console.log(`signature: ${parts[2].length} base64url characters (not checked here)`);
