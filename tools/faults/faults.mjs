// tools/faults/faults.mjs
// SPOILER: this file says what each fault in challenge 2 is. Read it only after you have found one.
//
// Each fault has:
//   symptom  what you see from the outside (node tools/fault.mjs list prints it)
//   start    how to start the broken copy
//   setup    changes one thing in the copy (or in Docker) after the copy is made
//   check    says whether the fault is fixed, without trusting the copy to tell the truth
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const START = 'Start it in a new terminal:\n  cd {dir}\n  npm start\nThen open http://127.0.0.1:{port} and read what you see.';

// DATABASE_URL with one part changed. new URL() keeps the rest exactly as it was.
function changeUrl(url, change) {
  const parsed = new URL(url);
  change(parsed);
  return parsed.toString();
}

const ok = (message) => ({ ok: true, message });
const notYet = (message) => ({ ok: false, message });

// The test task a check adds, and removes again.
async function addTask(base, body) {
  const response = await fetch(`${base}/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

export const FAULTS = {
  1: {
    symptom: 'Errand starts, but every page answers with an error.',
    start: START,
    // A typo in the database password: the last two letters swapped.
    setup(ctx, n) {
      const url = ctx.setting(n, 'DATABASE_URL');
      const wrong = changeUrl(url, (u) => {
        const p = decodeURIComponent(u.password);
        u.password = encodeURIComponent(p.length >= 2 ? `${p.slice(0, -2)}${p.at(-1)}${p.at(-2)}` : `${p}x`);
      });
      ctx.change(n, '.env', `DATABASE_URL=${url}`, `DATABASE_URL=${wrong}`);
    },
    async check(ctx, n) {
      return (await ctx.canQuery(ctx.setting(n, 'DATABASE_URL'), 'SELECT count(*) FROM tasks'))
        ? ok('the copy can sign in to the database')
        : notYet('the copy still cannot sign in to the database with the DATABASE_URL in its .env');
    },
  },

  2: {
    symptom: 'Errand runs, but all your tasks have disappeared.',
    start: START,
    // npm start loads .env.test, which points at another, empty database.
    async setup(ctx, n) {
      const url = ctx.setting(n, 'DATABASE_URL');
      const testUrl = changeUrl(url, (u) => { u.pathname = '/errand_test'; });
      ctx.docker(['exec', '-T', 'db', 'psql', '-U', 'errand', '-d', 'errand', '-c', 'CREATE DATABASE errand_test']);
      const { default: pg } = await import('pg');
      const client = new pg.Client({ connectionString: testUrl, connectionTimeoutMillis: 5000 });
      await client.connect();
      try {
        const has = (await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks'")).rows.length > 0;
        if (!has) {
          for (const file of ['001_create_tasks.sql', '002_add_priority.sql']) {
            await client.query(readFileSync(join(ctx.dir(n), 'db', 'migrations', file), 'utf8'));
          }
        }
      } finally { await client.end(); }
      ctx.write(n, '.env.test', `# Settings for running the tests against their own database.\n${ctx.read(n, '.env').replace(`DATABASE_URL=${url}`, `DATABASE_URL=${testUrl}`)}`);
      const pkg = JSON.parse(ctx.read(n, 'package.json'));
      pkg.scripts.start = 'node --env-file=.env.test src/server.js';
      ctx.write(n, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
    },
    async check(ctx, n) {
      const script = JSON.parse(ctx.read(n, 'package.json')).scripts?.start ?? '';
      const envFile = script.match(/--env-file=(\S+)/)?.[1] ?? '.env';
      const used = ctx.setting(n, 'DATABASE_URL', envFile) ?? '';
      const name = (u) => { try { return new URL(u).pathname; } catch { return ''; } };
      return name(used) === name(process.env.DATABASE_URL)
        ? ok(`npm start in the copy now uses the database ${name(used).slice(1)}, the one that holds your tasks`)
        : notYet(`npm start in the copy reads ${envFile}, which points at the database ${name(used).slice(1) || '(none)'}`);
    },
  },

  3: {
    symptom: 'Errand starts, but the page says there is an error. Nothing in the code changed.',
    start: START,
    // The Postgres container is stopped.
    setup(ctx) {
      ctx.docker(['stop', 'db']);
    },
    async check(ctx, n) {
      return (await ctx.canQuery(ctx.setting(n, 'DATABASE_URL')))
        ? ok('the database answers again')
        : notYet('nothing answers at the database address in the copy\'s .env');
    },
  },

  4: {
    symptom: 'Errand starts, but every page answers with an error, and the terminal names a host it cannot find.',
    start: START,
    // DATABASE_URL uses the Compose service name db, which only works inside Docker.
    setup(ctx, n) {
      const url = ctx.setting(n, 'DATABASE_URL');
      const inside = changeUrl(url, (u) => { u.hostname = 'db'; u.port = '5432'; });
      ctx.change(n, '.env', `DATABASE_URL=${url}`, `DATABASE_URL=${inside}`);
    },
    async check(ctx, n) {
      return (await ctx.canQuery(ctx.setting(n, 'DATABASE_URL')))
        ? ok('the copy reaches the database')
        : notYet('the copy still cannot reach the database at the address in its .env');
    },
  },

  5: {
    symptom: 'Tasks work, but Generate always fails.',
    start: START,
    // PRACTICE_API_URL is missing from .env, and the client no longer checks for it.
    setup(ctx, n) {
      const url = ctx.setting(n, 'PRACTICE_API_URL');
      ctx.change(n, '.env', `PRACTICE_API_URL=${url}\n`, '');
      ctx.change(n, 'src/practice-client.js',
        "  if (!url || !key) return { ok: false, status: 0, error: 'PRACTICE_API_URL or PRACTICE_API_KEY is not set', retryAfterSeconds: null };\n",
        '');
    },
    async check(ctx, n) {
      const url = ctx.setting(n, 'PRACTICE_API_URL');
      if (!url) return notYet('PRACTICE_API_URL is still not in the copy\'s .env');
      const response = await ctx.get(`${url}/version`);
      return response?.ok ? ok(`the practice API answers at ${url}`) : notYet(`nothing answers at ${url}/version`);
    },
  },

  6: {
    symptom: 'Tasks work, but Generate always fails with a 401.',
    start: START,
    // The copy points at a practice API that runs in live mode, with a test-mode key.
    setup(ctx, n) {
      ctx.background('practice API on port 4011 (fault 6)', ['practice-api/server.js'], {
        env: {
          PORT: '4011',
          PRACTICE_MODE: 'live',
          PRACTICE_TEST_KEY: process.env.PRACTICE_API_KEY ?? '',
          PRACTICE_LIVE_KEY: 'pk_live_fault6_9f3c1a7e5b2d8c4a6e0f1b3d',
          PRACTICE_MIN_DELAY_MS: '2000',
          PRACTICE_MAX_DELAY_MS: '5000',
        },
      });
      ctx.change(n, '.env', `PRACTICE_API_URL=${ctx.setting(n, 'PRACTICE_API_URL')}`, 'PRACTICE_API_URL=http://127.0.0.1:4011');
    },
    async check(ctx, n) {
      const url = ctx.setting(n, 'PRACTICE_API_URL');
      const key = ctx.setting(n, 'PRACTICE_API_KEY');
      const response = await ctx.get(`${url}/credits`, { headers: { Authorization: `Bearer ${key}` } });
      if (!response) return notYet(`nothing answers at ${url}`);
      if (response.ok) return ok('the key in the copy\'s .env matches the mode of the practice API it calls');
      return notYet(`the practice API at ${url} answers ${response.status}: ${(await response.json().catch(() => ({}))).error ?? ''}`);
    },
  },

  7: {
    symptom: 'You change Errand and start it again, but the page does not change.',
    start: 'An old copy of Errand is already running on port {port}.\nNow change the heading in {dir}/src/views/task-list.js from <h1>Errand</h1> to <h1>Errand: fault 7</h1>.\nThen start it in a new terminal:\n  cd {dir}\n  npm start\nOpen http://127.0.0.1:{port} and look at the heading.',
    // An old process holds the port, and this copy no longer explains EADDRINUSE.
    setup(ctx, n) {
      ctx.change(n, 'src/server.js',
        "    if (/** @type {NodeJS.ErrnoException} */ (err).code === 'EADDRINUSE') {\n      console.error(`Port ${process.env.PORT ?? 3000} is already in use by another program. Change PORT in .env and start again.`);\n    } else {\n      console.error(err);\n    }\n",
        '    console.error(err);\n');
      ctx.background('old Errand on port 3002 (fault 7)', ['src/server.js'], { cwd: ctx.dir(n) });
    },
    // Fixed means: the old program no longer holds the port, and the copy itself shows the change.
    // The check starts the copy on a spare port, so your own copy may be running or stopped.
    async check(ctx, n) {
      const old = ctx.backgroundPid('old Errand on port 3002 (fault 7)');
      if (old !== null && ctx.isRunning(old)) return notYet(`the old program (process ${old}) still holds port ${ctx.port}`);
      return ctx.withCopy(n, async (base) => ((await (await fetch(`${base}/`)).text()).includes('Errand: fault 7')
        ? ok('the old program is gone, and the copy shows your change')
        : notYet('the copy does not show the heading Errand: fault 7 yet')));
    },
  },

  8: {
    symptom: 'New tasks are saved, but with a strange title.',
    start: START,
    // A missing await: the title saved is a Promise, not text.
    setup(ctx, n) {
      ctx.change(n, 'src/services/tasks.js',
        "/** @param {number} ownerId */\nexport function listTasks",
        "// One space between words. It used to look the words up on a server, so it is async.\n/** @param {string} title */\nasync function tidyTitle(title) {\n  return title.replace(/\\s+/g, ' ');\n}\n\n/** @param {number} ownerId */\nexport function listTasks");
      ctx.change(n, 'src/services/tasks.js',
        'return { ok: true, task: await tasks.insert(ownerId, dto) };',
        'return { ok: true, task: await tasks.insert(ownerId, { ...dto, title: tidyTitle(dto.title) }) };');
    },
    async check(ctx, n) {
      return ctx.withCopy(n, async (base) => {
        const added = await addTask(base, { title: 'fault-check:  two   spaces' });
        await ctx.canQuery(process.env.DATABASE_URL, "DELETE FROM tasks WHERE title LIKE 'fault-check:%'");
        return added.body.title === 'fault-check: two spaces'
          ? ok('a new task keeps its title, with the spaces tidied')
          : notYet(`a task sent with the title "fault-check:  two   spaces" was saved as ${JSON.stringify(added.body.title ?? added.body)}`);
      });
    },
  },

  9: {
    symptom: 'You add a task with a due date, but the due date is always empty.',
    start: START,
    // The form sends due, the DTO reads due_date.
    setup(ctx, n) {
      ctx.change(n, 'src/shapes/task-request.js',
        "  if (record.due !== undefined && record.due !== null) {\n    if (isRealDate(record.due)) due = /** @type {string} */ (record.due);",
        "  if (record.due_date !== undefined && record.due_date !== null) {\n    if (isRealDate(record.due_date)) due = /** @type {string} */ (record.due_date);");
    },
    async check(ctx, n) {
      return ctx.withCopy(n, async (base) => {
        const added = await addTask(base, { title: 'fault-check: due', due: '2099-01-31' });
        await ctx.canQuery(process.env.DATABASE_URL, "DELETE FROM tasks WHERE title LIKE 'fault-check:%'");
        return added.body.due === '2099-01-31'
          ? ok('a due date sent by the form is saved')
          : notYet(`a task sent with due 2099-01-31 came back with due ${JSON.stringify("due" in added.body ? added.body.due : added.body)}`);
      });
    },
  },

  10: {
    symptom: 'A teammate changed a button. The server sends the new code, but you still see the old button.',
    start: 'Start it in a new terminal:\n  cd {dir}\n  npm start\nOpen http://127.0.0.1:{port} and look at the buttons.\nThen your teammate deploys the change. Run this in your first terminal:\n  node tools/fault.mjs 10 --deploy\nNow reload the page (press F5 once).',
    // The page script is a file served with a one-day cache, and the browser keeps using its copy.
    setup(ctx, n) {
      const view = ctx.read(n, 'src/views/task-list.js');
      const script = view.slice(view.indexOf('<script>') + '<script>'.length, view.indexOf('</script>'));
      ctx.change(n, 'src/views/task-list.js', `<script>${script}</script>`, '<script src="/app.js"></script>');
      const body = script.split('\n').map((line) => line.replace(/^  /, '')).join('\n').trim();
      ctx.write(n, 'src/app.js', `// The script the page loads: it labels the buttons and sends the form and the buttons to the API.\nconst LABEL = 'Generate';\ndocument.querySelectorAll('[data-generate]').forEach((button) => { button.textContent = LABEL; });\n${body}\n`);
      ctx.change(n, 'src/routes.js',
        "  router.add('GET', '/profile', profile.show);",
        "  router.add('GET', '/profile', profile.show);\n  router.add('GET', '/app.js', (req, res) => {\n    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');\n    res.setHeader('Cache-Control', 'public, max-age=86400');\n    res.end(readFileSync(new URL('./app.js', import.meta.url), 'utf8'));\n  });");
      ctx.change(n, 'src/routes.js', "import * as tasks from './controllers/tasks.js';", "import { readFileSync } from 'node:fs';\nimport * as tasks from './controllers/tasks.js';");
    },
    deploy(ctx, n) {
      ctx.change(n, 'src/app.js', "const LABEL = 'Generate';", "const LABEL = 'Ask the model';");
      console.log('Deployed: the server now sends the button text "Ask the model". Reload the page once (F5).');
    },
    async check(ctx, n) {
      if (!ctx.read(n, 'src/app.js').includes("'Ask the model'")) return notYet('run node tools/fault.mjs 10 --deploy first');
      return ctx.withCopy(n, async (base) => {
        const page = await (await fetch(`${base}/`)).text();
        const versioned = /<script src="\/app\.js\?v=[^"]+"><\/script>/.test(page) || /<script src="\/app\.[a-z0-9]+\.js"><\/script>/.test(page);
        const response = await fetch(`${base}/app.js`);
        const cache = response.headers.get('cache-control') ?? '';
        const fresh = /no-cache|no-store|max-age=0\b/.test(cache);
        return versioned || fresh
          ? ok(versioned ? 'the page asks for a new script address when the script changes' : `the script is sent with Cache-Control: ${cache}`)
          : notYet(`the script is still sent with Cache-Control: ${cache}, so a browser can keep an old copy for a day`);
      });
    },
  },
};
