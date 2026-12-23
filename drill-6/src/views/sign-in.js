// src/views/sign-in.js (provided in challenge 5; challenge 6 adds the "Sign in with" link)
// View: the page for someone who is not signed in. Two small forms, sign in and make an account.
// The script sends them to /auth/sign-in and /auth/sign-up. The browser keeps the sid cookie itself;
// no script here can read it (HttpOnly), and none needs to.

export function renderSignIn() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Errand: sign in</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
  form { margin-bottom: 1.5rem; }
  label { display: block; margin-bottom: 0.5rem; }
  .error { color: #a00; }
</style>
</head>
<body>
<h1>Errand</h1>
<h2>Sign in</h2>
<form id="sign-in">
  <label>Email <input name="email" type="email" autocomplete="username" required></label>
  <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
  <button type="submit">Sign in</button>
  <span id="sign-in-error" class="error"></span>
</form>
<h2>Or sign in with another site</h2>
<p><a id="sign-in-with-provider" href="/auth/provider/start">Sign in with the local provider</a></p>
<h2>New here? Make an account</h2>
<form id="sign-up">
  <label>Email <input name="email" type="email" autocomplete="username" required></label>
  <label>Password (at least 12 characters) <input name="password" type="password" autocomplete="new-password" minlength="12" required></label>
  <button type="submit">Make an account</button>
  <span id="sign-up-error" class="error"></span>
</form>
<p>Use a throwaway password for Errand, never one you use anywhere else.</p>
<script>
  const send = (path, form) => fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
  });
  const message = async (response) => {
    const body = await response.json();
    return body.error ?? (body.errors ?? []).join(', ');
  };
  document.getElementById('sign-in').addEventListener('submit', async (event) => {
    event.preventDefault();
    const response = await send('/auth/sign-in', new FormData(event.target));
    if (response.ok) location.reload();
    else document.getElementById('sign-in-error').textContent = await message(response);
  });
  document.getElementById('sign-up').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const made = await send('/auth/sign-up', form);
    if (!made.ok) { document.getElementById('sign-up-error').textContent = await message(made); return; }
    const signedIn = await send('/auth/sign-in', form);
    if (signedIn.ok) location.reload();
    else document.getElementById('sign-up-error').textContent = await message(signedIn);
  });
</script>
</body>
</html>
`;
}
