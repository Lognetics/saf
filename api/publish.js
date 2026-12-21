// Publish: copy the editor's draft to "published", keep a history copy, and tell Vercel to rebuild the site.
const { send, whoami, db, adminRole, configured } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!configured()) return send(res, 500, { error: 'The editor is not fully set up yet.' });

  const email = await whoami(req);
  if (!email) return send(res, 401, { error: 'Please sign in again.' });
  if (!(await adminRole(email))) return send(res, 403, { error: 'This account is not allowed to publish.' });

  const note = String((req.body && req.body.note) || '').slice(0, 200);
  const dr = await db('site_content?select=data&id=eq.draft&limit=1');
  const rows = dr.ok ? await dr.json() : [];
  if (!rows[0]) return send(res, 400, { error: 'There is no draft to publish yet.' });
  const data = rows[0].data;
  if (JSON.stringify(data).length > 5000000) return send(res, 400, { error: 'The draft is unusually large. Please contact your developer.' });

  const up = await db('site_content?on_conflict=id', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 'published', data, updated_at: new Date().toISOString(), updated_by: email }),
  });
  if (!up.ok) return send(res, 500, { error: 'Could not save the published version.' });
  await db('site_history', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data, published_by: email, note }) });

  const hook = process.env.VERCEL_DEPLOY_HOOK;
  if (!hook) return send(res, 200, { ok: true, deployed: false, message: 'Saved. The rebuild trigger is not set up yet.' });
  const h = await fetch(hook, { method: 'POST' });
  if (!h.ok) return send(res, 200, { ok: true, deployed: false, message: 'Saved, but the website could not be told to rebuild (' + h.status + ').' });
  return send(res, 200, { ok: true, deployed: true });
};
