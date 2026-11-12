/* Screens: dashboard, content sections, photo library, people with access, help. */

const PHOTO_MAPS = ['PHOTOS', 'PILLAR_PHOTOS', 'PROGRAMME_PHOTOS', 'NEWS_PHOTOS', 'STORY_PHOTOS', 'GET_INVOLVED_PHOTOS', 'STATUSES', 'PHOTOS_WITHHELD'];

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function pageHead(title, desc) {
  return el('div', { style: 'margin-bottom:1.2rem' }, el('h1', {}, title), desc ? el('p', { class: 'muted' }, desc) : null);
}

/* ---------- dashboard ---------- */
function viewDashboard(main) {
  main.className = 'main'; main.innerHTML = '';
  const n = unpublishedCount();
  const last = State.history[0];
  const wrap = el('div', { class: 'wrap' });
  wrap.append(pageHead('Welcome', 'Edit any page, photograph, person, partner, story or news post. Nothing goes live until you press Publish.'));

  wrap.append(el('div', { class: 'card' },
    el('div', { class: 'row' },
      el('div', {}, el('h2', { style: 'margin:0' }, n ? n + ' change' + (n === 1 ? '' : 's') + ' waiting to be published' : 'Everything is published'),
        el('p', { class: 'muted', style: 'margin:.2rem 0 0' }, last ? 'Last published ' + fmtDate(last.published_at) + (last.published_by ? ' by ' + last.published_by : '') : 'Nothing has been published from here yet.')),
      el('span', { class: 'spacer' }),
      el('button', { class: 'btn btn--primary', type: 'button', disabled: n === 0 ? true : null, onclick: doPublish }, 'Publish changes'))));

  const o = State.site.orphans || {};
  const lost = (o.texts || []).length + (o.images || []).length;
  if (lost) wrap.append(el('div', { class: 'card' }, el('span', { class: 'pill pill--warn' }, 'Heads up'),
    el('p', { style: 'margin:.5rem 0 0' }, lost + ' earlier edit' + (lost === 1 ? '' : 's') + ' no longer match any text or photograph on the site (the original wording was changed by the developer), so they are not showing. Open the page and edit it again if needed.')));

  wrap.append(el('div', { class: 'grid grid--2' },
    el('a', { class: 'card', href: '#/pages/', style: 'text-decoration:none' }, el('h3', {}, 'Edit pages'), el('p', { class: 'muted', style: 'margin:0' }, 'See the real page and click on any text or photograph to change it.')),
    el('a', { class: 'card', href: '#/photos', style: 'text-decoration:none' }, el('h3', {}, 'Photo library'), el('p', { class: 'muted', style: 'margin:0' }, 'Upload new photographs and replace existing ones.')),
    el('a', { class: 'card', href: '#/s/people', style: 'text-decoration:none' }, el('h3', {}, 'People'), el('p', { class: 'muted', style: 'margin:0' }, 'Board, advisers and team: photographs and biographies.')),
    el('a', { class: 'card', href: '#/s/news', style: 'text-decoration:none' }, el('h3', {}, 'News and stories'), el('p', { class: 'muted', style: 'margin:0' }, 'Write news posts, add video stories and the documentary.'))));

  const hist = el('div', { class: 'card' }, el('h2', {}, 'Earlier versions'),
    el('p', { class: 'muted small' }, 'Every time you publish, the site as it was is kept. You can bring an earlier version back into your draft, then publish it again.'));
  if (!State.history.length) hist.append(el('p', { class: 'muted' }, 'No earlier versions yet.'));
  else {
    const t = el('table', { class: 't' });
    State.history.forEach(h => t.append(el('tr', {}, el('td', {}, fmtDate(h.published_at)), el('td', { class: 'muted' }, h.published_by || ''), el('td', {}, h.note || ''),
      el('td', {}, el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
        if (await confirmDialog('Replace your current draft with this earlier version? Your unpublished changes will be lost.', 'Restore this version', true)) {
          try { await restoreHistory(h.id); toast('Restored into your draft. Review it, then publish.'); viewDashboard(main); } catch (e) { toast(e.message, true); }
        }
      } }, 'Restore')))));
    hist.append(t);
  }
  wrap.append(hist);
  main.append(wrap);
}

async function doPublish() {
  const n = unpublishedCount();
  if (n === 0 && !State.dirty) { toast('Nothing to publish.'); return; }
  const note = el('input', { type: 'text', placeholder: 'Optional note, for example "Updated board photos"' });
  const m = openModal('Publish to the live site', el('div', {},
    el('p', {}, 'Your changes will go live on the website. This usually takes one to two minutes.'),
    el('label', {}, 'Note for the record', note),
    el('div', { class: 'row', style: 'margin-top:1rem' }, el('span', { class: 'spacer' }),
      el('button', { class: 'btn', type: 'button', onclick: () => m.close(null) }, 'Cancel'),
      el('button', { class: 'btn btn--primary', type: 'button', onclick: () => m.close(note.value || '') }, 'Publish now'))), { small: true });
  const answer = await m.done;
  if (answer === null) return;
  const btn = $('#btn-publish'); btn.disabled = true; btn.textContent = 'Publishing…';
  try {
    await publish(answer);
    toast('Published. The live site updates in about 1 to 2 minutes.');
  } catch (e) { toast('Publishing failed: ' + (e.message || e), true); }
  btn.textContent = 'Publish'; updateStatus();
  if (location.hash === '' || location.hash === '#/') viewDashboard($('#main'));
}

/* ---------- content sections ---------- */
function viewSection(main, id) {
  main.className = 'main'; main.innerHTML = '';
  const wrap = el('div', { class: 'wrap' });
  const sec = SECTIONS.find(s => s.id === id);
  if (!sec) { return viewOther(main); }
  wrap.append(pageHead(sec.title, sec.desc));
  sec.blocks.forEach(b => wrap.append(blockCard(b)));
  main.append(wrap);
}

function blockCard(b) {
  const card = el('div', { class: 'card', id: 'blk-' + b.v });
  const head = el('div', { class: 'row' }, el('h2', { style: 'margin:0' }, b.title), el('span', { class: 'spacer' }));
  const badge = el('span', { class: 'pill pill--warn', hidden: !isChanged(b.v) || null }, 'Changed');
  const reset = el('button', { class: 'btn btn--sm btn--ghost', type: 'button', hidden: !isChanged(b.v) || null, onclick: async () => {
    if (await confirmDialog('Undo all your changes to "' + b.title + '" and go back to the original?', 'Undo changes', true)) { resetVar(b.v); card.replaceWith(blockCard(b)); }
  } }, 'Undo all changes');
  head.append(badge, reset);
  card.append(head);
  if (b.hint) card.append(el('p', { class: 'muted small' }, b.hint));
  const def = Object.assign({}, b.def);
  const body = renderField(def, getVar(b.v), val => { setVar(b.v, val); badge.hidden = reset.hidden = !isChanged(b.v); }, null);
  card.append(el('div', { style: 'margin-top:.8rem' }, body));
  return card;
}

function viewOther(main) {
  main.className = 'main'; main.innerHTML = '';
  const known = new Set(); SECTIONS.forEach(s => s.blocks.forEach(b => known.add(b.v)));
  const used = new Set(State.site.usedVars || []);
  const names = Object.keys(State.seed).filter(n => !known.has(n) && !PHOTO_MAPS.includes(n) && used.has(n)).sort();
  const wrap = el('div', { class: 'wrap' }, pageHead('Everything else', 'Other text on the site that does not have its own section. Most of it can also be edited by clicking on the page itself.'));
  if (!names.length) wrap.append(el('p', { class: 'muted' }, 'Nothing else to edit here.'));
  names.forEach(n => {
    const def = inferDef(State.seed[n]); if (!def) return;
    wrap.append(blockCard({ v: n, title: n.toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), def }));
  });
  main.append(wrap);
}

/* ---------- photo library ---------- */
function viewPhotos(main) {
  main.className = 'main'; main.innerHTML = '';
  const wrap = el('div', { class: 'wrap', style: 'max-width:1100px' });
  wrap.append(pageHead('Photo library', 'All the photographs the site can use. Click one to change its description or replace the picture. To use a different photograph on a page, open the page and click the photograph.'));
  wrap.append(el('div', { class: 'row', style: 'margin-bottom:1rem' }, el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
    const f = await chooseFile('image/*'); if (!f) return;
    const alt = await promptDialog('Describe the photograph', 'A short description for people who cannot see it', ''); if (alt === null) return;
    try { toast('Uploading…'); addLibraryPhoto(await uploadFile(f), alt); toast('Added to the library'); viewPhotos(main); } catch (e) { toast('Upload failed: ' + (e.message || e), true); }
  } }, 'Upload a photograph')));
  const grid = el('div', { class: 'photos' });
  Object.entries(library()).forEach(([key, p]) => grid.append(el('button', { class: 'photo', type: 'button', onclick: () => editPhoto(key, main) },
    el('img', { src: photoThumb(key), alt: '', loading: 'lazy' }), el('span', {}, (p.alt || key).slice(0, 70)))));
  wrap.append(grid, el('p', { class: 'muted small', style: 'margin-top:1rem' }, 'Photographs are resized when the site is published. Large phone photographs are fine.'));
  main.append(wrap);
}

function editPhoto(key, main) {
  const lib = clone(library()); const p = lib[key];
  const alt = el('textarea', { style: 'min-height:70px' }, p.alt || '');
  const focus = el('select', {}, [['center', 'Centre'], ['upper', 'Upper part (faces near the top)'], ['top', 'Top']].map(([v, l]) => el('option', { value: v, selected: v === (p.focus || 'center') }, l)));
  const img = el('img', { src: photoThumb(key), alt: '', style: 'max-width:100%;max-height:320px;border-radius:10px' });
  const m = openModal('Photograph', el('div', {}, img,
    el('div', { class: 'field', style: 'margin-top:1rem' }, el('span', { class: 'lab' }, 'Description (read aloud for people who cannot see the picture)'), alt),
    el('div', { class: 'field' }, el('span', { class: 'lab' }, 'When the photograph is cropped, keep'), focus),
    el('div', { class: 'row' },
      el('button', { class: 'btn', type: 'button', onclick: async () => {
        const f = await chooseFile('image/*'); if (!f) return;
        try { toast('Uploading…'); p.url = await uploadFile(f); img.src = p.url; toast('New picture chosen. Save below.'); } catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, 'Replace the picture'),
      key.startsWith('u-') ? el('button', { class: 'btn btn--danger', type: 'button', onclick: async () => { if (await confirmDialog('Remove this photograph from the library?', 'Remove', true)) { delete lib[key]; setVar('PHOTOS', lib); m.close(true); viewPhotos(main); } } }, 'Remove') : null,
      el('span', { class: 'spacer' }),
      el('button', { class: 'btn btn--primary', type: 'button', onclick: () => { p.alt = alt.value.trim(); p.focus = focus.value; lib[key] = p; setVar('PHOTOS', lib); m.close(true); viewPhotos(main); } }, 'Save'))));
}

/* ---------- people with access ---------- */
async function viewUsers(main) {
  main.className = 'main'; main.innerHTML = '';
  const wrap = el('div', { class: 'wrap' }, pageHead('People with access', 'Who can sign in to this editor.'));
  const pw = el('input', { type: 'password', placeholder: 'New password (at least 10 characters)', autocomplete: 'new-password' });
  wrap.append(el('div', { class: 'card' }, el('h2', {}, 'Change my password'), el('div', { class: 'row' }, pw,
    el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
      if (pw.value.length < 10) { toast('Use at least 10 characters.', true); return; }
      const { error } = await sb.auth.updateUser({ password: pw.value }); if (error) toast(error.message, true); else { toast('Password changed'); pw.value = ''; }
    } }, 'Change password'))));
  if (State.role !== 'owner') { wrap.append(el('p', { class: 'muted' }, 'Only an owner can add or remove people.')); main.append(wrap); return; }
  const box = el('div', { class: 'card' }, el('h2', {}, 'Who can edit'), el('p', { class: 'muted' }, 'Loading…'));
  wrap.append(box); main.append(wrap);
  async function call(body) {
    const { data, error } = await sb.functions.invoke('admins', { body });
    if (error) { let msg = error.message; try { const j = await error.context.json(); if (j.error) msg = j.error; } catch (_) {} throw new Error(msg); }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  async function draw() {
    let res; try { res = await call({ action: 'list' }); } catch (e) { box.innerHTML = ''; box.append(el('h2', {}, 'Who can edit'), el('p', { class: 'error' }, e.message)); return; }
    box.innerHTML = ''; box.append(el('h2', {}, 'Who can edit'));
    const t = el('table', { class: 't' });
    res.admins.forEach(a => t.append(el('tr', {}, el('td', {}, a.email), el('td', {}, el('span', { class: 'pill' }, a.role)),
      el('td', {}, a.email === State.user.email ? el('span', { class: 'muted' }, 'You') : el('div', { class: 'row' },
        el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => { const p = await promptDialog('New password for ' + a.email, 'At least 10 characters', ''); if (p) { try { await call({ action: 'password', email: a.email, password: p }); toast('Password changed'); } catch (e) { toast(e.message, true); } } } }, 'Set password'),
        el('button', { class: 'btn btn--sm btn--danger', type: 'button', onclick: async () => { if (await confirmDialog('Remove ' + a.email + '? They will no longer be able to sign in.', 'Remove', true)) { try { await call({ action: 'remove', email: a.email }); draw(); } catch (e) { toast(e.message, true); } } } }, 'Remove'))))));
    box.append(t);
    const em = el('input', { type: 'email', placeholder: 'Email address' }), ps = el('input', { type: 'password', placeholder: 'Temporary password (10+ characters)', autocomplete: 'new-password' });
    box.append(el('h3', { style: 'margin-top:1.2rem' }, 'Add someone'), el('div', { class: 'row' }, em, ps,
      el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
        try { await call({ action: 'add', email: em.value.trim(), password: ps.value, role: 'editor' }); toast('Added. Send them the address of this editor and their password.'); draw(); } catch (e) { toast(e.message, true); }
      } }, 'Add')));
  }
  draw();
}

/* ---------- help ---------- */
function viewHelp(main) {
  main.className = 'main'; main.innerHTML = '';
  main.append(el('div', { class: 'wrap help' }, pageHead('How this works'),
    el('div', { class: 'card' },
      el('h2', {}, 'The three steps'),
      el('ol', {}, el('li', {}, el('b', {}, 'Edit. '), 'Open a page under "Edit pages", click any text to change it, or click a photograph to swap it. Use the sections on the left for people, partners, news, stories, contact details, donations and so on.'),
        el('li', {}, el('b', {}, 'Check. '), 'Your changes are saved automatically as a draft that only you can see. Nothing is live yet.'),
        el('li', {}, el('b', {}, 'Publish. '), 'Press the orange Publish button. The live website updates in a minute or two.'))),
    el('div', { class: 'card' }, el('h2', {}, 'Good to know'),
      el('ul', {}, el('li', {}, 'Made a mistake? Under "Earlier versions" on the home screen you can bring back any previous version.'),
        el('li', {}, 'If the same wording appears on several pages you are asked whether to change this page only or all of them.'),
        el('li', {}, 'Upload photographs straight from your phone. They are resized for you.'),
        el('li', {}, 'To add a video story, paste its YouTube link under Stories and videos. The picture is fetched for you.'),
        el('li', {}, 'Programmes, pillars and the main menu have a fixed structure. You can change their words and pictures, but adding a new pillar or page needs your developer.'),
        el('li', {}, 'Please do not publish photographs of people who have not agreed to appear on the website.')))));
}
