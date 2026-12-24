// src/controllers/profile.js
// Controller: HTTP in, HTTP out. It asks the service and builds the answer with a view model.
// Challenge 5: it runs behind signedIn() (src/routes.js), so the profile is the signed-in user's.
import { getProfile } from '../services/profile.js';
import { toUserResponse } from '../shapes/user-response.js';

/** @type {import('../router.js').Handler} */
export async function show(req, res, ctx) {
  const user = await getProfile(ctx.user.id);
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(toUserResponse(user));
}
