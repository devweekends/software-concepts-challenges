# Results: challenge 5, part 1

Replace every line in angle brackets with your own output or words. Use a throwaway password, never a real one.

## Two users, one password

The output of `docker compose exec db psql -U errand -d errand -c "SELECT email, password_hash FROM users ORDER BY id DESC LIMIT 2;"` after two sign-ups with the same password:

```
<paste here>
```

## The session cookie

The response headers of `curl.exe -s -i -c cookies.txt -X POST http://127.0.0.1:3000/auth/sign-in -H "Content-Type: application/json" --data "@login.json"` (keep the `Set-Cookie` line):

```
<paste here>
```

## A cookie after sign-out

The status line of `curl.exe -s -i -b cookies.txt http://127.0.0.1:3000/tasks` after you signed out with the same cookie file (copy `cookies.txt` to `old-cookies.txt` before you sign out, and send that one):

```
<paste here>
```

## Another user's task

The answer when your second user asks for one of your first user's tasks (`curl.exe -s -i -b second.txt http://127.0.0.1:3000/tasks/<id>`):

```
<paste here>
```

## The daily limit

The answer of Generate after 200 credits today (status, `Retry-After` and body):

```
<paste here>
```

## The tests

The summary lines of `npm test`:

```
<paste here>
```

## The drill

The fault write-up line (symptom, first hypothesis, evidence, cause, minutes to find). The full write-up is in `drill-5.md`:

<write here>

## One attack, defended

Pick one of the four attacks (a stolen cookie, a cookie over plain HTTP, another site's form, a guessed task id). Which part of Errand stops it or limits it, and what would still go wrong without that part:

<write here>
