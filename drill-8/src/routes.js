// src/routes.js
// Route: the URL and the method pick a controller. No SQL, no HTML, no rules.
// Challenge 5: signedIn(...) lets a request through only with a live session (401 otherwise).
// The page, sign-up, sign-in, sign-out and the webhook stay open: the webhook is checked by its signature.
import * as tasks from './controllers/tasks.js';
import * as profile from './controllers/profile.js';
import * as generations from './controllers/generations.js';
import * as auth from './controllers/auth.js';
import * as provider from './controllers/provider.js';
import * as usage from './usage/index.js';
import { signedIn } from './auth/current-user.js';

/** @param {ReturnType<typeof import('./router.js').createRouter>} router */
export function registerRoutes(router) {
  router.add('GET', '/', tasks.listPage);
  router.add('GET', '/tasks', signedIn(tasks.list));
  router.add('POST', '/tasks', signedIn(tasks.create));
  router.add('GET', '/tasks/:id', signedIn(tasks.show));
  router.add('POST', '/tasks/:id/done', signedIn(tasks.markDone));
  router.add('POST', '/tasks/:id/generate', signedIn(tasks.generate));
  router.add('GET', '/profile', signedIn(profile.show));
  // Challenge 4: Generate in the background, its status, and the webhook that brings the result.
  router.add('POST', '/tasks/:id/generations', signedIn(generations.create));
  router.add('GET', '/generations/:id', signedIn(generations.show));
  router.add('POST', '/webhooks/practice', generations.receiveWebhook);
  // Challenge 5: accounts and sessions.
  router.add('POST', '/auth/sign-up', auth.signUp);
  router.add('POST', '/auth/sign-in', auth.signIn);
  router.add('POST', '/auth/sign-out', auth.signOut);
  // Challenge 6: "Sign in with" the local identity provider. Both are open: nobody is signed in yet.
  router.add('GET', '/auth/provider/start', provider.start);
  router.add('GET', '/auth/provider/callback', provider.callback);
  // Challenge 8: version 1 of the usage contract. The account is the signed-in user.
  router.add('GET', '/usage/v1/days/:date', signedIn(usage.showDay));
}
