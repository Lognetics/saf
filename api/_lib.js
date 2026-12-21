// Shared helpers for the editor's server functions. Secrets come from environment variables, never from the browser.
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const ANON = process.env.SUPABASE_ANON_KEY || '';
const SECRET = process.env.SUPABASE_SECRET_KEY || '';

function send(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

// The signed-in person's email, verified by Supabase from their sign-in token.
async function whoami(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const r = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: ANON, Authorization: 'Bearer ' + token } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.email ? String(u.email).toLowerCase() : null;
}

// Calls made with the secret key (bypass row-level security). Used only after whoami + the admins check.
function db(path, opts) {
  opts = opts || {};
  return fetch(URL_ + '/rest/v1/' + path, Object.assign({}, opts, {
    headers: Object.assign({ apikey: SECRET, 'Content-Type': 'application/json' }, opts.headers || {}),
  }));
}
function authAdmin(path, opts) {
  opts = opts || {};
  return fetch(URL_ + '/auth/v1/admin/' + path, Object.assign({}, opts, {
    headers: Object.assign({ apikey: SECRET, 'Content-Type': 'application/json' }, opts.headers || {}),
  }));
}

async function adminRole(email) {
  const r = await db('admins?select=role&email=eq.' + encodeURIComponent(email) + '&limit=1');
  if (!r.ok) return null;
  const rows = await r.json();
  return rows[0] ? rows[0].role : null;
}

module.exports = { send, whoami, db, authAdmin, adminRole, configured: () => !!(URL_ && ANON && SECRET) };
