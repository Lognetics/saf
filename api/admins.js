// Who can use the editor. Owners only.
const { send, whoami, db, authAdmin, adminRole, configured } = require('./_lib');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function findUserId(addr) {
  for (let page = 1; page < 20; page++) {
    const r = await authAdmin('users?page=' + page + '&per_page=200');
    if (!r.ok) return null;
    const j = await r.json();
    const users = j.users || [];
    const hit = users.find(u => String(u.email || '').toLowerCase() === addr);
    if (hit) return hit.id;
    if (users.length < 200) break;
  }
  return null;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!configured()) return send(res, 500, { error: 'The editor is not fully set up yet.' });
  const me = await whoami(req);
  if (!me) return send(res, 401, { error: 'Please sign in again.' });
  if ((await adminRole(me)) !== 'owner') return send(res, 403, { error: 'Only an owner can do this.' });

  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();

  if (body.action === 'list') {
    const r = await db('admins?select=email,role,created_at&order=created_at');
    return send(res, 200, { admins: r.ok ? await r.json() : [] });
  }
  if (!EMAIL.test(email)) return send(res, 400, { error: 'That email address does not look right.' });

  if (body.action === 'add' || body.action === 'password') {
    const password = String(body.password || '');
    if (password.length < 10) return send(res, 400, { error: 'The password must be at least 10 characters.' });
    let id = await findUserId(email);
    if (body.action === 'password' && !id) return send(res, 404, { error: 'No such user.' });
    const r = id
      ? await authAdmin('users/' + id, { method: 'PUT', body: JSON.stringify({ password, email_confirm: true }) })
      : await authAdmin('users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); return send(res, 400, { error: j.msg || j.message || 'Could not save that user.' }); }
    if (body.action === 'add') {
      const role = body.role === 'owner' ? 'owner' : 'editor';
      const a = await db('admins?on_conflict=email', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ email, role }) });
      if (!a.ok) return send(res, 500, { error: 'Could not add them to the list.' });
    }
    return send(res, 200, { ok: true });
  }

  if (body.action === 'remove') {
    if (email === me) return send(res, 400, { error: 'You cannot remove yourself.' });
    await db('admins?email=eq.' + encodeURIComponent(email), { method: 'DELETE' });
    const id = await findUserId(email);
    if (id) await authAdmin('users/' + id, { method: 'DELETE' });
    return send(res, 200, { ok: true });
  }
  return send(res, 400, { error: 'Unknown action.' });
};
