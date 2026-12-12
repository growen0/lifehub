// Who is signed in: {email, admin}. Used by the sign-in page to send Glen to the dashboard and others to the guest page.
import { send, who } from './_lib.js';
export default async function handler(req, res) {
  try { const u = await who(req); send(res, 200, { email: u.email, admin: u.admin }) }
  catch (e) { send(res, e.status || 500, { error: e.message || String(e) }) }
}
