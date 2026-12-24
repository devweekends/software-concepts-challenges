// src/views/task-list.js
// View: the HTML page. It shows the view models it is given and knows nothing else.
// No SQL, no rules. The small script at the end sends the form and the buttons to the API.

/** @param {unknown} value */
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
  ));
}

/** @param {ReturnType<typeof import('../shapes/task-response.js').toTaskResponse>} task */
function renderTask(task) {
  const due = task.due ? ` - due ${escapeHtml(task.due)} (${escapeHtml(task.dueIn)})` : '';
  const priority = ` (${escapeHtml(task.priority)})`;
  const state = task.done ? ' [done]' : '';
  const buttons = task.done ? '' : `<button data-done="${task.id}">Done</button> `;
  return `<li>${escapeHtml(task.title)}${priority}${due}${state}
    ${buttons}<button data-generate="${task.id}">Generate</button>
    <span class="answer" id="answer-${task.id}"></span></li>`;
}

/**
 * Challenge 9: the search form. A GET form: the search goes in the address, /?q=...&mode=...
 * @param {{ q: string, mode: string, error: string }} search
 */
function renderSearch(search) {
  const option = (value, label) => `<option value="${value}"${search.mode === value ? ' selected' : ''}>${label}</option>`;
  const showAll = search.q ? ' <a href="/">Show all tasks</a>' : '';
  return `<form id="search" method="get" action="/">
  <label>Search <input name="q" value="${escapeHtml(search.q)}"></label>
  <select name="mode">${option('plain', 'plain (ILIKE)')}${option('typo', 'typos (trigrams)')}${option('words', 'words (full text)')}</select>
  <button type="submit">Search</button>${showAll}
  <span class="error">${escapeHtml(search.error)}</span>
</form>`;
}

/**
 * @param {ReturnType<typeof import('../shapes/task-response.js').toTaskResponse>[]} tasks the view models
 * @param {{ email?: string }} [who]  challenge 5: the signed-in user's email, shown with a Sign out button
 * @param {{ q: string, mode: string, error: string }} [search]  challenge 9: the search, if there is one
 */
export function renderTaskList(tasks, who = {}, search = { q: '', mode: 'plain', error: '' }) {
  const empty = search.q ? '<li>No task matches.</li>' : '<li>No tasks yet.</li>';
  const items = tasks.length > 0 ? tasks.map(renderTask).join('\n') : empty;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Errand</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
  li { margin-bottom: 0.75rem; }
  .answer { display: block; color: #444; }
  .error { color: #a00; }
</style>
</head>
<body>
<h1>Errand</h1>
<p>Signed in as ${escapeHtml(who.email ?? '')} <button id="sign-out">Sign out</button></p>
<form id="new-task">
  <label>Title <input name="title" required></label>
  <label>Due <input name="due" type="date"></label>
  <label>Priority <select name="priority"><option>low</option><option selected>normal</option><option>high</option></select></label>
  <button type="submit">Add task</button>
  <span id="form-error" class="error"></span>
</form>
${renderSearch(search)}
<ul id="tasks">
${items}
</ul>
<script>
  const show = (id, text, isError) => {
    const target = document.getElementById(id);
    target.textContent = text;
    target.className = isError ? 'error' : 'answer';
  };
  document.getElementById('new-task').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const body = { title: form.get('title') };
    if (form.get('due')) body.due = form.get('due');
    body.priority = form.get('priority');
    const response = await fetch('/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (response.ok) location.reload();
    else show('form-error', (await response.json()).errors.join(', '), true);
  });
  document.getElementById('tasks').addEventListener('click', async (event) => {
    const done = event.target.dataset.done;
    const generate = event.target.dataset.generate;
    if (done) {
      await fetch('/tasks/' + done + '/done', { method: 'POST' });
      location.reload();
    } else if (generate) {
      // Challenge 4: ask for the work, get 202 at once, then ask the status address every 2 seconds.
      const accepted = await fetch('/tasks/' + generate + '/generations', { method: 'POST' });
      if (accepted.status !== 202) {
        const refused = await accepted.json().catch(() => ({}));
        show('answer-' + generate, 'Generate was refused (' + accepted.status + (refused.error ? ': ' + refused.error : '') + ')', true);
        return;
      }
      const { statusUrl } = await accepted.json();
      show('answer-' + generate, 'Accepted. The practice API is working on it; you can close this page.', false);
      for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const status = await (await fetch(statusUrl)).json();
        if (status.status === 'done') { show('answer-' + generate, status.text, false); return; }
        if (status.status === 'failed') { show('answer-' + generate, 'Failed: ' + status.error, true); return; }
      }
    }
  });
  // Challenge 5: sign-out ends the session on the server; the page then shows the sign-in form.
  document.getElementById('sign-out').addEventListener('click', async () => {
    await fetch('/auth/sign-out', { method: 'POST' });
    location.reload();
  });
</script>
</body>
</html>
`;
}
