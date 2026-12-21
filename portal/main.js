/* Boot, sign-in and routing. */

let cleanupView = null;

function setTitle(t) { const e = $('#page-title'); if (e) e.textContent = t; document.title = t + ' · Site editor'; }

function buildSide() {
  const nav = $('#nav'); nav.innerHTML = '';
  const link = (href, label, icon, extra) => el('a', { class: 'nav', href, 'data-h': href }, ic(icon), label, extra || null);
  const sec = id => { const s = SECTIONS.find(x => x.id === id); return link('#/s/' + id, s.title, s.icon); };
  nav.append(
    link('#/', 'Home', 'home'),
    el('h2', {}, 'Edit your site'),
    link('#/pages/', 'Edit pages', 'layout', el('i', { class: 'dot', id: 'nav-dot', hidden: true })),
    sec('newpages'), sec('menu'), sec('look'),
    el('h2', {}, 'Content'),
    ...['people', 'partners', 'news', 'stories', 'projects', 'programmes', 'about', 'serve', 'involve', 'contact', 'donate', 'accountability'].map(sec),
    link('#/s/other', 'Everything else', 'settings'),
    el('h2', {}, 'Media'), link('#/photos', 'Photo library', 'image'),
    el('h2', {}, 'Account'), link('#/users', 'People with access', 'key'), link('#/help', 'How this works', 'help'));
}

function route() {
  if (cleanupView) { try { cleanupView(); } catch (_) {} cleanupView = null; }
  const h = location.hash || '#/';
  const main = $('#main');
  $$('#nav a.nav').forEach(a => a.classList.toggle('is-active', h === a.getAttribute('data-h') || (h.startsWith('#/pages') && a.getAttribute('data-h') === '#/pages/')));
  $('#side').classList.remove('is-open');
  if (h.startsWith('#/pages')) cleanupView = renderVisual(main, h.slice('#/pages'.length) || '/');
  else if (h.startsWith('#/s/other')) viewOther(main);
  else if (h.startsWith('#/s/')) viewSection(main, h.slice(4));
  else if (h === '#/photos') viewPhotos(main);
  else if (h === '#/users') viewUsers(main);
  else if (h === '#/help') viewHelp(main);
  else viewDashboard(main);
}

async function signOut() {
  if (State.dirty && !(await confirmDialog('You have changes that are still being saved. Sign out anyway?', 'Sign out', true))) return;
  await sb.auth.signOut(); location.hash = ''; location.reload();
}

async function startApp() {
  $('#login').hidden = true; $('#app').hidden = false;
  buildSide();
  const email = State.user.email || '';
  $('#avatar').textContent = (email[0] || '?').toUpperCase();
  $('#whoami').textContent = email;
  $('#btn-signout').innerHTML = ico('logout');
  $('#btn-signout').onclick = signOut;
  $('#menu-btn').innerHTML = ico('menu');
  $('#btn-view').innerHTML = ico('external') + ' <span>View site</span>';
  $('#btn-save').innerHTML = ico('save') + ' <span>Save</span>';
  $('#btn-publish').innerHTML = ico('send') + '<span class="badge" hidden>0</span> Publish';
  $('#main').innerHTML = '<div class="wrap"><div class="skeleton" style="height:120px;margin-bottom:1rem"></div><div class="skeleton" style="height:240px"></div></div>';
  try {
    const { data: admin } = await sb.from('admins').select('email,role').ilike('email', email).maybeSingle();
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
    $('#login').hidden = false; $('.login__panel').innerHTML = '<div class="login__card"><h1>Not set up yet</h1><p class="muted">The editor has not been connected to its database. Ask your developer to finish the set-up.</p></div>';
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
