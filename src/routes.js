// src/routes.js
// Route: the URL and the method pick a controller. No SQL, no HTML, no rules.
import * as tasks from './controllers/tasks.js';
import * as profile from './controllers/profile.js';
import * as generations from './controllers/generations.js';

/** @param {ReturnType<typeof import('./router.js').createRouter>} router */
export function registerRoutes(router) {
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
}
