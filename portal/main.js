/* Boot, sign-in and routing. */

let cleanupView = null;

function buildSide() {
  const side = $('#side'); side.innerHTML = '';
  const link = (href, label) => el('a', { href, 'data-h': href }, label);
  side.append(link('#/', 'Home'), el('h2', {}, 'Pages'), link('#/pages/', 'Edit pages'),
    el('h2', {}, 'Content'), ...SECTIONS.map(s => link('#/s/' + s.id, s.title)), link('#/s/other', 'Everything else'),
    el('h2', {}, 'Media'), link('#/photos', 'Photo library'),
    el('h2', {}, 'Account'), link('#/users', 'People with access'), link('#/help', 'How this works'),
    el('a', { href: '#', onclick: async e => { e.preventDefault(); if (State.dirty && !(await confirmDialog('You have unsaved changes. Sign out anyway?', 'Sign out', true))) return; await sb.auth.signOut(); location.hash = ''; location.reload(); } }, 'Sign out'));
}

function route() {
  if (cleanupView) { try { cleanupView(); } catch (_) {} cleanupView = null; }
  const h = location.hash || '#/';
  const main = $('#main');
  $$('#side a').forEach(a => a.classList.toggle('is-active', h === a.getAttribute('data-h') || (h.startsWith('#/pages') && a.getAttribute('data-h') === '#/pages/')));
  $('#side').classList.remove('is-open');
  if (h.startsWith('#/pages')) cleanupView = renderVisual(main, h.slice('#/pages'.length) || '/');
  else if (h.startsWith('#/s/other')) viewOther(main);
  else if (h.startsWith('#/s/')) viewSection(main, h.slice(4));
  else if (h === '#/photos') viewPhotos(main);
  else if (h === '#/users') viewUsers(main);
  else if (h === '#/help') viewHelp(main);
  else viewDashboard(main);
}

async function startApp() {
  $('#login').hidden = true; $('#app').hidden = false;
  buildSide();
  try {
    const { data: admin } = await sb.from('admins').select('email,role').ilike('email', State.user.email).maybeSingle();
    if (!admin) { $('#app').hidden = true; $('#login').hidden = false; showLoginError('This account is not allowed to edit the site.'); await sb.auth.signOut(); return; }
    State.role = admin.role;
    await loadAll();
  } catch (e) {
    $('#main').innerHTML = ''; $('#main').append(el('div', { class: 'wrap' }, el('h1', {}, 'Something went wrong'), el('p', { class: 'error' }, e.message || String(e))));
    return;
  }
  window.addEventListener('hashchange', route);
  route();
}

function showLoginError(msg) { const e = $('#login-error'); e.textContent = msg; e.hidden = !msg; }

async function boot() {
  if (!initClient()) {
    $('#login').hidden = false; $('#login-form').innerHTML = '<h1>Not set up yet</h1><p class="muted">The editor has not been connected to its database. Ask your developer to finish the set-up.</p>';
    return;
  }
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault(); showLoginError('');
    const { data, error } = await sb.auth.signInWithPassword({ email: $('#login-email').value.trim(), password: $('#login-pass').value });
    if (error) { showLoginError('Wrong email or password.'); return; }
    State.user = data.user; startApp();
  });
  $('#btn-save').addEventListener('click', () => saveDraft(false));
  $('#btn-publish').addEventListener('click', doPublish);
  $('#menu-btn').addEventListener('click', () => $('#side').classList.toggle('is-open'));
  window.addEventListener('beforeunload', e => { if (State.dirty) { e.preventDefault(); e.returnValue = ''; } });
  const { data } = await sb.auth.getSession();
  if (data.session) { State.user = data.session.user; startApp(); } else $('#login').hidden = false;
}

document.addEventListener('DOMContentLoaded', boot);
