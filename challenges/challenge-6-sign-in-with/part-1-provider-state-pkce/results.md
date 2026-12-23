# Results: challenge 6, part 1

Replace every line in angle brackets with your own output or words. Shorten long values (codes, states, tokens) to their first 8 characters and `...` if you like.

## One sign-in, address by address

The addresses Chrome visited during one sign-in with the provider, from the Network tab (Preserve log ticked), in order, with the status of each:

```
<paste here>
```

## Your ID token

The output of `node tools/decode-jwt.mjs` after a sign-in:

```
<paste here>
```

## A code without the verifier

The provider's answer when you swap a code for tokens without the `code_verifier` (the `curl.exe` command in the README):

```
<paste here>
```

## The tests

The summary lines of `node --env-file=.env --test test/provider-sign-in.test.js`, with the provider running:

```
<paste here>
```

## The drill

What the drill copy showed after the provider sent you back, and what the callback request carried in the Network tab:

```
<paste here>
```

The fault write-up line (symptom, first hypothesis, evidence, cause, minutes to find). The full write-up is in `drill-6.md`:

<write here>

## Three tokens

In one sentence each: what the ID token proves, what the access token is for, and why the refresh token changes at every refresh:

<write here>
