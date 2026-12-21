/* Screens: dashboard, content sections, photo library, people with access, help. */

const PHOTO_MAPS = ['PHOTOS', 'PILLAR_PHOTOS', 'PROGRAMME_PHOTOS', 'NEWS_PHOTOS', 'STORY_PHOTOS', 'GET_INVOLVED_PHOTOS', 'STATUSES', 'PHOTOS_WITHHELD'];

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000, pl = (n, u) => n + ' ' + u + (n === 1 ? '' : 's') + ' ago';
  if (s < 90) return 'just now'; if (s < 3600) return pl(Math.round(s / 60), 'minute');
  if (s < 86400) return pl(Math.round(s / 3600), 'hour'); return pl(Math.round(s / 86400), 'day');
}

function pageHead(title, desc, icon) {
  return el('div', { class: 'head' }, icon ? el('div', { class: 'head__ico' }, ic(icon)) : null, el('div', {}, el('h1', {}, title), desc ? el('p', {}, desc) : null));
}

/* ---------- dashboard ---------- */
function viewDashboard(main) {
  setTitle('Home');
  main.className = 'main'; main.innerHTML = '';
  const n = unpublishedCount();
  const last = State.history[0];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const wrap = el('div', { class: 'wrap' });

  wrap.append(el('div', { class: 'hero' },
    el('div', {}, el('h1', {}, greet + '.'),
      el('p', {}, n ? 'You have ' + n + ' change' + (n === 1 ? '' : 's') + ' waiting. When you are happy with them, publish to put them on the live website.'
        : 'Everything you have edited is live. Pick something below to keep improving the site.')),
    el('span', { class: 'spacer' }),
    el('button', { class: 'btn btn--primary', type: 'button', disabled: n === 0 ? true : null, onclick: doPublish }, ic('send'), n ? 'Publish ' + n + ' change' + (n === 1 ? '' : 's') : 'Nothing to publish')));

  const people = (getVar('BOARD') || []).length + (getVar('EXECUTIVE') || []).length;
  wrap.append(el('div', { class: 'stats' },
    stat(State.site.pages.filter(p => !p.noindex).length, 'Pages on the site'),
    stat(Object.keys(library()).length, 'Photographs in the library'),
    stat(people, 'People listed'),
    stat((getVar('NEWS') || []).length + (getVar('EXTERNAL_STORIES') || []).length, 'News posts and stories')));

  wrap.append(el('h2', { style: 'margin:1.6rem 0 .8rem' }, 'What would you like to do?'));
  wrap.append(el('div', { class: 'grid grid--3' },
    tile('#/pages/', 'layout', 'Edit a page', 'See the real page and click any text or photograph to change it.'),
    tile('#/s/news', 'news', 'Write a news post', 'Add an update with a photograph. It gets its own page.'),
    tile('#/s/stories', 'play', 'Add a video story', 'Paste a YouTube link and the picture is fetched for you.'),
    tile('#/s/people', 'users', 'Update the team', 'Photographs, biographies and roles for the board and staff.'),
    tile('#/photos', 'image', 'Manage photographs', 'Upload new photographs or replace existing ones.'),
    tile('#/s/newpages', 'plus', 'Create a new page', 'An annual report, a campaign or an event, with text, photos and video.')));

  const o = State.site.orphans || {};
  const lost = (o.texts || []).length + (o.images || []).length + (o.links || []).length;
  if (lost) wrap.append(el('div', { class: 'card', style: 'border-color:#F1D3A6;background:#FFF9F0' }, el('div', { class: 'row' }, ic('alert'), el('b', {}, 'Heads up')),
    el('p', { style: 'margin:.4rem 0 0' }, lost + ' earlier edit' + (lost === 1 ? '' : 's') + ' no longer match anything on the site, because the original wording was changed by your developer. They are not showing. Open the page and edit it again if you still need it.')));

  const cols = el('div', { class: 'grid grid--2', style: 'align-items:start' });
  const hist = el('div', { class: 'card' }, el('h2', {}, 'Recent publishes'));
  if (!State.history.length) hist.append(el('p', { class: 'muted' }, 'Nothing has been published yet. Your first Publish will appear here, and every version is kept so you can go back.'));
  else {
    const tl = el('div', { class: 'timeline' });
    State.history.slice(0, 6).forEach(h => tl.append(el('div', { class: 'tl' }, el('div', { class: 'tl__dot' }, ic('clock')),
      el('div', {}, el('b', {}, h.note || 'Published'), el('span', {}, ago(h.published_at) + (h.published_by ? ' by ' + h.published_by : ''))),
      el('span', { class: 'spacer' }),
      el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
        if (await confirmDialog('Replace your current draft with this earlier version? Your unpublished changes will be lost.', 'Restore this version', true)) {
          try { await restoreHistory(h.id); toast('Restored into your draft. Review it, then publish.'); viewDashboard(main); } catch (e) { toast(e.message, true); }
        }
      } }, ic('undo'), 'Restore'))));
    hist.append(tl);
  }
  const side = el('div', {},
    el('div', { class: 'card' }, el('h2', {}, 'Your live site'),
      el('a', { class: 'preview', href: '/', target: '_blank', rel: 'noopener', style: 'display:block', 'aria-label': 'Open the live site' }, el('iframe', { src: '/', title: 'Live site preview', tabindex: '-1', loading: 'lazy' })),
      el('p', { class: 'muted small', style: 'margin:.7rem 0 0' }, last ? 'Last published ' + ago(last.published_at) + '.' : 'Not published from here yet.')),
    el('div', { class: 'card' }, el('h2', {}, 'Good to know'),
      el('ul', { class: 'tips' }, ...[
        'Changes are saved as a private draft as you type. Nothing is public until you press Publish.',
        'Click any text on a page to edit it. If it appears on several pages you choose where the change applies.',
        'Photographs are resized for you, so upload straight from your phone.',
        'Made a mistake? Restore any earlier version from the list.'].map(t => el('li', {}, ic('sparkle'), t)))));
  cols.append(hist, side);
  wrap.append(cols);
  main.append(wrap);
}
const stat = (n, label) => el('div', { class: 'stat' }, el('b', {}, String(n)), el('span', {}, label));
const tile = (href, icon, title, desc) => el('a', { class: 'card card--link tile', href }, el('div', { class: 'head__ico' }, ic(icon)), el('div', {}, el('h3', {}, title), el('p', {}, desc)));

async function doPublish() {
  const n = unpublishedCount();
  if (n === 0 && !State.dirty) { toast('Nothing to publish.'); return; }
  const note = el('input', { type: 'text', placeholder: 'Optional note, for example "Updated board photos"' });
  const m = openModal('Publish to the live site', el('div', {},
    el('p', {}, 'Your ' + n + ' change' + (n === 1 ? '' : 's') + ' will go live on the website. This usually takes one to two minutes.'),
    el('label', {}, 'A note for the record', note),
    el('div', { class: 'row', style: 'margin-top:1.2rem' }, el('span', { class: 'spacer' }),
      el('button', { class: 'btn', type: 'button', onclick: () => m.close(null) }, 'Cancel'),
      el('button', { class: 'btn btn--primary', type: 'button', onclick: () => m.close(note.value || '') }, ic('send'), 'Publish now'))), { small: true });
  const answer = await m.done;
  if (answer === null) return;
  const btn = $('#btn-publish'); btn.disabled = true; btn.lastChild.textContent = ' Publishing…';
  try { await publish(answer); toast('Published. The live site updates in about a minute or two.'); }
  catch (e) { toast('Publishing failed: ' + (e.message || e), true); }
  btn.lastChild.textContent = ' Publish'; updateStatus();
  if (!location.hash || location.hash === '#/') viewDashboard($('#main'));
}

/* ---------- content sections ---------- */
function viewSection(main, id) {
  const sec = SECTIONS.find(s => s.id === id);
  if (!sec) return viewOther(main);
  setTitle(sec.title);
  main.className = 'main'; main.innerHTML = '';
  const wrap = el('div', { class: 'wrap' });
  wrap.append(pageHead(sec.title, sec.desc, sec.icon));
  if (sec.blocks.length > 2) wrap.append(el('div', { class: 'blocknav' }, sec.blocks.map(b => el('a', { href: '#/s/' + id, onclick: e => { e.preventDefault(); document.getElementById('blk-' + b.v).scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, b.title))));
  sec.blocks.forEach(b => wrap.append(blockCard(b)));
  main.append(wrap);
}

function blockCard(b) {
  const card = el('div', { class: 'card', id: 'blk-' + b.v });
  const badge = el('span', { class: 'pill pill--warn', hidden: !isChanged(b.v) || null }, 'Edited');
  const reset = el('button', { class: 'btn btn--sm btn--ghost', type: 'button', hidden: !isChanged(b.v) || null, onclick: async () => {
    if (await confirmDialog('Undo all your changes to "' + b.title + '" and go back to the original?', 'Undo changes', true)) { resetVar(b.v); card.replaceWith(blockCard(b)); }
  } }, ic('undo'), 'Undo my changes');
  card.append(el('div', { class: 'block__head' }, el('h2', {}, b.title), badge, el('span', { class: 'spacer' }), reset));
  if (b.hint) card.append(el('p', { class: 'muted small', style: 'margin-bottom:.9rem' }, b.hint));
  card.append(el('div', { style: 'margin-top:.7rem' }, renderField(Object.assign({}, b.def), getVar(b.v), val => { setVar(b.v, val); badge.hidden = reset.hidden = !isChanged(b.v); }, null)));
  return card;
}

function viewOther(main) {
  setTitle('Everything else');
  main.className = 'main'; main.innerHTML = '';
  const known = new Set(); SECTIONS.forEach(s => s.blocks.forEach(b => known.add(b.v)));
  const used = new Set(State.site.usedVars || []);
  const names = Object.keys(State.seed).filter(n => !known.has(n) && !PHOTO_MAPS.includes(n) && used.has(n)).sort();
  const wrap = el('div', { class: 'wrap' }, pageHead('Everything else', 'Other text on the site that does not have its own section. Most of it can also be edited by clicking on the page itself.', 'settings'));
  if (!names.length) wrap.append(el('div', { class: 'empty' }, ic('check'), 'Nothing else to edit here.'));
  names.forEach(n => {
    const def = inferDef(State.seed[n]); if (!def) return;
    wrap.append(blockCard({ v: n, title: n.toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), def }));
  });
  main.append(wrap);
}

/* ---------- photo library ---------- */
function viewPhotos(main) {
  setTitle('Photo library');
  main.className = 'main'; main.innerHTML = '';
  const wrap = el('div', { class: 'wrap', style: 'max-width:1180px' });
  wrap.append(pageHead('Photo library', 'Every photograph the site can use. Click one to change its description or replace the picture. To use a different photograph on a page, open the page and click the photograph.', 'image'));
  const search = el('input', { type: 'text', placeholder: 'Search by description…', style: 'max-width:320px' });
  let filter = 'all';
  const seg = el('div', { class: 'seg' }, [['all', 'All'], ['uploaded', 'Uploaded by you'], ['original', 'Original']].map(([v, l]) => el('button', { type: 'button', class: v === 'all' ? 'is-on' : '', onclick: e => { filter = v; $$('button', seg).forEach(b => b.classList.toggle('is-on', b === e.currentTarget)); draw(); } }, l)));
  wrap.append(el('div', { class: 'row', style: 'margin-bottom:1rem' }, search, seg, el('span', { class: 'spacer' }),
    el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
      const f = await chooseFile('image/*'); if (!f) return;
      const alt = await promptDialog('Describe the photograph', 'A short description for people who cannot see it', ''); if (alt === null) return;
      try { toast('Uploading…'); addLibraryPhoto(await uploadFile(f), alt); toast('Added to the library'); viewPhotos(main); } catch (e) { toast('Upload failed: ' + (e.message || e), true); }
    } }, ic('upload'), 'Upload a photograph')));
  const grid = el('div', { class: 'photos' });
  function draw() {
    grid.innerHTML = '';
    const q = search.value.toLowerCase();
    Object.entries(library()).filter(([k, p]) => (filter === 'all' || (filter === 'uploaded') === !!p.url) && (!q || (p.alt || '').toLowerCase().includes(q) || k.includes(q))).forEach(([key, p]) =>
      grid.append(el('button', { class: 'photo', type: 'button', onclick: () => editPhoto(key, main) },
        p.url ? el('span', { class: 'pill' }, 'Uploaded') : null, el('img', { src: photoThumb(key), alt: '', loading: 'lazy' }), el('span', {}, (p.alt || key).slice(0, 80)))));
    if (!grid.children.length) grid.append(el('div', { class: 'empty', style: 'grid-column:1/-1' }, ic('image'), 'No photographs match.'));
  }
  search.addEventListener('input', draw); draw();
  wrap.append(grid, el('p', { class: 'muted small', style: 'margin-top:1.2rem' }, 'Photographs are resized and optimised when the site is published, so large phone photographs are fine.'));
  main.append(wrap);
}

function editPhoto(key, main) {
  const lib = clone(library()); const p = lib[key];
  const alt = el('textarea', { style: 'min-height:80px' }, p.alt || '');
  const focus = el('select', {}, [['center', 'Centre'], ['upper', 'Upper part (faces near the top)'], ['top', 'Top']].map(([v, l]) => el('option', { value: v, selected: v === (p.focus || 'center') }, l)));
  const img = el('img', { src: photoThumb(key), alt: '', style: 'max-width:100%;max-height:340px;border-radius:12px;display:block;margin:0 auto' });
  const m = openModal('Photograph', el('div', {}, img,
    el('div', { class: 'field', style: 'margin-top:1.1rem' }, el('span', { class: 'lab' }, 'Description (read aloud for people who cannot see the picture)'), alt),
    el('div', { class: 'field' }, el('span', { class: 'lab' }, 'When the photograph is cropped, keep'), focus),
    el('div', { class: 'row' },
      el('button', { class: 'btn', type: 'button', onclick: async () => {
        const f = await chooseFile('image/*'); if (!f) return;
        try { toast('Uploading…'); p.url = await uploadFile(f); img.src = p.url; toast('New picture chosen. Press Save.'); } catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, ic('upload'), 'Replace the picture'),
      key.startsWith('u-') ? el('button', { class: 'btn btn--danger', type: 'button', onclick: async () => { if (await confirmDialog('Remove this photograph from the library?', 'Remove', true)) { delete lib[key]; setVar('PHOTOS', lib); m.close(true); viewPhotos(main); } } }, ic('trash'), 'Remove') : null,
      el('span', { class: 'spacer' }),
      el('button', { class: 'btn btn--primary', type: 'button', onclick: () => { p.alt = alt.value.trim(); p.focus = focus.value; lib[key] = p; setVar('PHOTOS', lib); m.close(true); viewPhotos(main); } }, ic('check'), 'Save'))));
}

/* ---------- people with access ---------- */
async function viewUsers(main) {
  setTitle('People with access');
  main.className = 'main'; main.innerHTML = '';
  const wrap = el('div', { class: 'wrap' }, pageHead('People with access', 'Who can sign in to this editor.', 'key'));
  const pw = el('input', { type: 'password', placeholder: 'New password (at least 10 characters)', autocomplete: 'new-password', style: 'max-width:340px' });
  wrap.append(el('div', { class: 'card' }, el('h2', {}, 'Change my password'), el('div', { class: 'row' }, pw,
    el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
      if (pw.value.length < 10) { toast('Use at least 10 characters.', true); return; }
      const { error } = await sb.auth.updateUser({ password: pw.value }); if (error) toast(error.message, true); else { toast('Password changed'); pw.value = ''; }
    } }, 'Change password'))));
  if (State.role !== 'owner') { wrap.append(el('p', { class: 'muted' }, 'Only an owner can add or remove people.')); main.append(wrap); return; }
  const box = el('div', { class: 'card' }, el('h2', {}, 'Who can edit'), el('div', { class: 'skeleton', style: 'height:80px' }));
  wrap.append(box); main.append(wrap);
  const call = body => api('admins', body);
  async function draw() {
    let res; try { res = await call({ action: 'list' }); } catch (e) { box.innerHTML = ''; box.append(el('h2', {}, 'Who can edit'), el('p', { class: 'error' }, e.message)); return; }
    box.innerHTML = ''; box.append(el('h2', {}, 'Who can edit'));
    const t = el('table', { class: 't' });
    res.admins.forEach(a => t.append(el('tr', {}, el('td', {}, el('div', { class: 'row' }, el('div', { class: 'avatar' }, (a.email[0] || '?').toUpperCase()), el('b', {}, a.email))), el('td', {}, el('span', { class: 'pill' }, a.role === 'owner' ? 'Owner' : 'Editor')),
      el('td', {}, a.email === State.user.email ? el('span', { class: 'muted' }, 'You') : el('div', { class: 'row', style: 'justify-content:flex-end' },
        el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => { const p = await promptDialog('New password for ' + a.email, 'At least 10 characters', ''); if (p) { try { await call({ action: 'password', email: a.email, password: p }); toast('Password changed'); } catch (e) { toast(e.message, true); } } } }, ic('key'), 'Set password'),
        el('button', { class: 'btn btn--sm btn--danger', type: 'button', onclick: async () => { if (await confirmDialog('Remove ' + a.email + '? They will no longer be able to sign in.', 'Remove', true)) { try { await call({ action: 'remove', email: a.email }); draw(); } catch (e) { toast(e.message, true); } } } }, ic('trash'), 'Remove'))))));
    box.append(t);
    const em = el('input', { type: 'email', placeholder: 'Email address' }), ps = el('input', { type: 'password', placeholder: 'Temporary password (10+ characters)', autocomplete: 'new-password' });
    box.append(el('h3', { style: 'margin-top:1.4rem' }, 'Add someone'), el('div', { class: 'grid grid--2' }, em, ps),
      el('div', { class: 'row', style: 'margin-top:.8rem' }, el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
        try { await call({ action: 'add', email: em.value.trim(), password: ps.value, role: 'editor' }); toast('Added. Send them the address of this editor and their password.'); draw(); } catch (e) { toast(e.message, true); }
      } }, ic('plus'), 'Add person'), el('span', { class: 'muted small' }, 'They can edit and publish, but cannot add or remove people.')));
  }
  draw();
}

/* ---------- help ---------- */
function viewHelp(main) {
  setTitle('How this works');
  main.className = 'main'; main.innerHTML = '';
  const step = (n, t, d) => el('div', { class: 'tile', style: 'margin-bottom:1rem' }, el('div', { class: 'head__ico' }, el('b', {}, n)), el('div', {}, el('h3', {}, t), el('p', {}, d)));
  main.append(el('div', { class: 'wrap help' }, pageHead('How this works', 'A two-minute guide.', 'help'),
    el('div', { class: 'card' }, el('h2', {}, 'Three steps'),
      step('1', 'Edit', 'Open "Edit pages", pick a page and click any text to change it, or click a photograph to swap it. Use the sections on the left for people, partners, news, stories, contact details, donations and more.'),
      step('2', 'Check', 'Everything is saved automatically as a private draft. Nothing is live yet, so you can take your time.'),
      step('3', 'Publish', 'Press the orange Publish button. The live website updates in a minute or two.')),
    el('div', { class: 'grid grid--2' },
      el('div', { class: 'card' }, el('h3', {}, 'You can change'), el('ul', { class: 'tips' }, ...[
        'Any heading, paragraph, caption or list on any page', 'Any photograph, and your logo and colours', 'Button labels and where they go', 'The main menu and footer links',
        'People, partners, news, stories, videos and projects', 'Phone, email, social links, bank details and donation amounts', 'The search-engine listing of every page', 'Whole new pages'].map(t => el('li', {}, ic('check'), t)))),
      el('div', { class: 'card' }, el('h3', {}, 'Good to know'), el('ul', { class: 'tips' }, ...[
        'Made a mistake? Restore any earlier version from the home screen.', 'If the same wording appears on several pages you choose whether to change one page or all of them.',
        'Programmes, pillars and the set of built-in pages have a fixed structure: you can change their words and pictures, but adding a new one needs your developer.',
        'Please do not publish photographs of people who have not agreed to appear on the website.'].map(t => el('li', {}, ic('sparkle'), t)))))));
}
