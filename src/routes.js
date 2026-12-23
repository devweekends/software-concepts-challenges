// src/routes.js
// Route: the URL and the method pick a controller. No SQL, no HTML, no rules.
import * as tasks from './controllers/tasks.js';
import * as profile from './controllers/profile.js';
import * as generations from './controllers/generations.js';
import * as auth from './controllers/auth.js';
import { signedIn } from './auth/current-user.js';

/** @param {ReturnType<typeof import('./router.js').createRouter>} router */
export function registerRoutes(router) {
  // TODO(auth): wrap every task, generation and profile route in signedIn(...), for example
  //   router.add('GET', '/tasks', signedIn(tasks.list));
  // Leave five open: GET / (it shows the sign-in page), the three /auth routes and the webhook.
  void signedIn;
  router.add('GET', '/', tasks.listPage);
  router.add('GET', '/tasks', tasks.list);
  router.add('POST', '/tasks', tasks.create);
  router.add('GET', '/tasks/:id', tasks.show);
  router.add('POST', '/tasks/:id/done', tasks.markDone);
  router.add('POST', '/tasks/:id/generate', tasks.generate);
  router.add('GET', '/profile', profile.show);
  // Challenge 4: Generate in the background, its status, and the webhook that brings the result.
  router.add('POST', '/tasks/:id/generations', generations.create);
  router.add('GET', '/generations/:id', generations.show);
  router.add('POST', '/webhooks/practice', generations.receiveWebhook);
  // Challenge 5: accounts and sessions.
  router.add('POST', '/auth/sign-up', auth.signUp);
  router.add('POST', '/auth/sign-in', auth.signIn);
  router.add('POST', '/auth/sign-out', auth.signOut);
}
