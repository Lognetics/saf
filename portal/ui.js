/* UI building blocks: toasts, dialogs, photo picker and the schema-driven form renderer. */

function toast(msg, isErr) {
  const t = el('div', { class: 'toast ' + (isErr ? 'toast--err' : 'toast--ok') }, ic(isErr ? 'alert' : 'check'), el('span', {}, msg));
  $('#toast-root').append(t);
  setTimeout(() => t.remove(), isErr ? 7000 : 3600);
}

function openModal(title, body, opts) {
  opts = opts || {};
  const root = $('#modal-root');
  const box = el('div', { class: 'modal__box' + (opts.small ? ' modal__box--sm' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    el('div', { class: 'modal__head' }, el('h2', {}, title),
      el('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Close', onclick: () => close(null) }, ic('x'))),
    body);
  const wrap = el('div', { class: 'modal', onclick: e => { if (e.target === wrap) close(null); } }, box);
  let resolve; const done = new Promise(r => resolve = r);
  function close(v) { wrap.remove(); document.removeEventListener('keydown', esc); resolve(v); }
  const esc = e => { if (e.key === 'Escape') close(null); };
  document.addEventListener('keydown', esc);
  root.append(wrap);
  const first = box.querySelector('input,textarea,select'); if (first) first.focus();
  return { close, done, box };
}

function confirmDialog(message, okLabel, danger) {
  const m = openModal('Please confirm', el('div', {},
    el('p', {}, message),
    el('div', { class: 'row' }, el('span', { class: 'spacer' }),
      el('button', { class: 'btn', type: 'button', onclick: () => m.close(false) }, 'Cancel'),
      el('button', { class: 'btn ' + (danger ? 'btn--danger' : 'btn--primary'), type: 'button', onclick: () => m.close(true) }, okLabel || 'OK'))), { small: true });
  return m.done.then(v => !!v);
}

function promptDialog(title, label, initial) {
  const input = el('input', { type: 'text', value: initial || '' });
  const m = openModal(title, el('form', { onsubmit: e => { e.preventDefault(); m.close(input.value.trim()); } },
    el('label', {}, label, input),
    el('div', { class: 'row', style: 'margin-top:1rem' }, el('span', { class: 'spacer' }),
      el('button', { class: 'btn', type: 'button', onclick: () => m.close(null) }, 'Cancel'),
      el('button', { class: 'btn btn--primary', type: 'submit' }, 'OK'))), { small: true });
  return m.done;
}

function chooseFile(accept) {
  return new Promise(res => {
    const i = el('input', { type: 'file', accept });
    i.addEventListener('change', () => res(i.files[0] || null));
    i.addEventListener('cancel', () => res(null));
    i.click();
  });
}

/* ---------- photo picker ---------- */
function pickPhoto(current) {
  const grid = el('div', { class: 'photos' });
  const search = el('input', { type: 'text', placeholder: 'Search photographs…', style: 'max-width:300px' });
  const draw = () => {
    grid.innerHTML = '';
    const q = search.value.toLowerCase();
    Object.entries(library()).filter(([k, p]) => !q || (p.alt || '').toLowerCase().includes(q) || k.includes(q)).forEach(([key, p]) => {
      grid.append(el('button', { class: 'photo' + (key === current ? ' is-sel' : ''), type: 'button', onclick: () => m.close(key), title: p.alt || key },
        p.url ? el('span', { class: 'pill', style: 'padding:.05rem .5rem' }, 'Uploaded') : null,
        el('img', { src: photoThumb(key), alt: '', loading: 'lazy' }), el('span', {}, (p.alt || key).slice(0, 70))));
    });
    if (!grid.children.length) grid.append(el('div', { class: 'empty', style: 'grid-column:1/-1' }, ic('image'), 'No photographs match that search.'));
  };
  const m = openModal('Choose a photograph', el('div', {},
    el('div', { class: 'row', style: 'margin-bottom:1rem' }, search, el('span', { class: 'spacer' }),
      el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
        const f = await chooseFile('image/*'); if (!f) return;
        const alt = await promptDialog('Describe the photograph', 'A short description for people who cannot see it (for example "Children reading together in a classroom")', '');
        if (alt === null) return;
        try { toast('Uploading…'); const url = await uploadFile(f); m.close(addLibraryPhoto(url, alt)); }
        catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, ic('upload'), 'Upload a new photograph')),
    grid));
  search.addEventListener('input', draw); draw();
  return m.done;
}

/* ---------- form renderer ---------- */
function autosize(t) { t.style.height = 'auto'; t.style.height = Math.min(640, Math.max(84, t.scrollHeight + 2)) + 'px'; }

function field(label, node, hint, required) {
  return el('div', { class: 'field' }, label ? el('span', { class: 'lab' }, label, required ? el('span', { class: 'req' }, '*') : null) : null, node, hint ? el('p', { class: 'hint' }, hint) : null);
}

function mediaUrl(v, dir) {
  if (v && (String(v).startsWith('http') || String(v).startsWith('/'))) return v;
  return v && dir ? dir + v : '';
}
function previewSrc(def, rec, value) {
  const direct = mediaUrl(value);
  if (direct) return direct;
  if (def.defaultSrc) return def.defaultSrc;
  if (def.k === 'photo' && rec && rec.slug) return `/assets/img/people/${rec.slug}.jpg`;
  if (def.k === 'logo' && value) return `/assets/img/partners/${value}`;
  if (def.k === 'thumb' && rec && rec.youtube_id) return `/assets/img/video/${rec.youtube_id}.jpg`;
  return '';
}

function ytId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:shorts\/|watch\?v=|embed\/))([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : '';
}

function pagesDatalist() {
  let dl = $('#pages-dl');
  if (!dl) {
    dl = el('datalist', { id: 'pages-dl' }, State.site.pages.filter(p => !p.noindex).map(p => el('option', { value: p.url }, p.title)));
    document.body.append(dl);
  }
  return 'pages-dl';
}

/* Render one value. `set(newValue)` is called on every change. `parent` is the record or object it sits in. */
function renderField(def, value, set, parent) {
  const t = def.t;
  if (t === 'text' || t === 'url' || t === 'link') {
    const i = el('input', { type: 'text', value: value == null ? '' : value, readonly: def.readonly || null, list: t === 'link' ? pagesDatalist() : null,
      placeholder: t === 'url' ? 'https://…' : t === 'link' ? '/page/ or https://…' : null });
    i.addEventListener('input', () => set(i.value));
    return i;
  }
  if (t === 'number') {
    const i = el('input', { type: 'number', value: value == null ? '' : value, step: 'any' });
    i.addEventListener('input', () => set(i.value === '' ? null : Number(i.value)));
    return i;
  }
  if (t === 'date') { const i = el('input', { type: 'date', value: value || '' }); i.addEventListener('input', () => set(i.value)); return i; }
  if (t === 'color') {
    const c = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#000000' });
    const code = el('code', {}, value || '');
    c.addEventListener('input', () => { code.textContent = c.value.toUpperCase(); set(c.value.toUpperCase()); });
    return el('div', { class: 'swatch' }, c, code);
  }
  if (t === 'long') {
    const a = el('textarea', {}, value == null ? '' : value);
    a.addEventListener('input', () => { set(a.value); autosize(a); });
    setTimeout(() => autosize(a), 0);
    return a;
  }
  if (t === 'select') {
    const opts = typeof def.options === 'function' ? def.options() : def.options;
    const s = el('select', {}, opts.map(([v, l]) => el('option', { value: v, selected: String(v) === String(value == null ? '' : value) }, l)));
    s.addEventListener('change', () => set(s.value === '' ? null : s.value));
    return s;
  }
  if (t === 'multiselect') {
    const opts = typeof def.options === 'function' ? def.options() : def.options;
    const cur = new Set(value || []);
    return el('div', { class: 'chips' }, opts.map(([v, l]) => {
      const c = el('input', { type: 'checkbox', checked: cur.has(v) });
      c.addEventListener('change', () => { c.checked ? cur.add(v) : cur.delete(v); set(opts.map(o => o[0]).filter(x => cur.has(x))); });
      return el('label', { class: 'chip' }, c, l);
    }));
  }
  if (t === 'photokey') return renderPhotoKey(value, set);
  if (t === 'strings') return renderStrings(value || [], set, def);
  if (t === 'image') return renderImage(def, value, set, parent);
  if (t === 'file') return renderFile(def, value, set);
  if (t === 'youtube') return renderYoutube(def, value, set, parent);
  if (t === 'records') return renderRecords(def, value || [], set);
  if (t === 'rows') return renderRows(def, value || [], set);
  if (t === 'object') return renderObject(def, value || {}, set);
  if (t === 'objmap') return renderObjMap(def, value || {}, set);
  return el('p', { class: 'muted' }, 'Not editable here');
}

function renderPhotoKey(value, set) {
  const box = el('div', { class: 'drop' });
  const draw = () => {
    box.innerHTML = '';
    box.append(value && library()[value] ? el('img', { src: photoThumb(value), alt: '' }) : el('div', { class: 'noimg' }, ic('image')),
      el('div', {}, el('p', {}, value && library()[value] ? (library()[value].alt || value).slice(0, 80) : 'No photograph chosen'),
        el('div', { class: 'row' },
          el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => { const k = await pickPhoto(value); if (k) { value = k; set(k); draw(); } } }, ic('image'), value ? 'Change' : 'Choose'),
          value ? el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { value = ''; set(''); draw(); } }, 'Remove') : null)));
  };
  draw();
  return box;
}

function renderStrings(list, set, def) {
  list = list.slice();
  const wrap = el('div', { class: 'list' });
  const redraw = () => {
    wrap.innerHTML = '';
    list.forEach((s, i) => {
      const a = el('textarea', { style: 'min-height:64px' }, s);
      a.addEventListener('input', () => { list[i] = a.value; set(list.slice()); autosize(a); });
      setTimeout(() => autosize(a), 0);
      wrap.append(el('div', { class: 'list__item' }, a, el('div', { class: 'list__btns' },
        el('button', { class: 'iconbtn', type: 'button', title: 'Move up', disabled: i === 0 || null, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; set(list.slice()); redraw(); } }, ic('up')),
        el('button', { class: 'iconbtn', type: 'button', title: 'Move down', disabled: i === list.length - 1 || null, onclick: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; set(list.slice()); redraw(); } }, ic('down')),
        el('button', { class: 'iconbtn iconbtn--danger', type: 'button', title: 'Remove', onclick: () => { list.splice(i, 1); set(list.slice()); redraw(); } }, ic('trash')))));
    });
    wrap.append(el('div', {}, el('button', { class: 'btn btn--sm', type: 'button', onclick: () => { list.push(''); set(list.slice()); redraw(); } }, ic('plus'), 'Add')));
  };
  redraw();
  return wrap;
}

function renderImage(def, value, set, parent) {
  const box = el('div', { class: 'drop' });
  async function take(f) {
    if (!f || !/^image\//.test(f.type)) { toast('Please choose an image file.', true); return; }
    try { toast('Uploading…'); const url = await uploadFile(f, { maxSide: def.k === 'logo' ? 1200 : 1800 });
      value = url; set(url); if (def.logoFlag && parent) parent[def.logoFlag] = true; draw(); toast('Uploaded'); }
    catch (e) { toast('Upload failed: ' + (e.message || e), true); }
  }
  const draw = () => {
    box.innerHTML = '';
    const src = previewSrc(def, parent, value);
    box.append(src ? el('img', { src, alt: '', class: (def.k === 'logo' || def.contain) ? 'contain' : '' }) : el('div', { class: 'noimg' }, ic('image')),
      el('div', {}, el('p', {}, value ? 'Drop a new picture here to replace it.' : 'Drop a picture here, or choose one.'),
        el('div', { class: 'row' },
          el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => take(await chooseFile('image/*')) }, ic('upload'), value ? 'Replace picture' : 'Upload a picture'),
          value ? el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { value = null; set(null); if (def.logoFlag && parent) parent[def.logoFlag] = null; draw(); } }, 'Remove') : null)));
  };
  box.addEventListener('dragover', e => { e.preventDefault(); box.classList.add('is-over'); });
  box.addEventListener('dragleave', () => box.classList.remove('is-over'));
  box.addEventListener('drop', e => { e.preventDefault(); box.classList.remove('is-over'); take(e.dataTransfer.files[0]); });
  draw();
  return box;
}

function renderFile(def, value, set) {
  const box = el('div', { class: 'drop' });
  const draw = () => {
    box.innerHTML = '';
    const href = value ? (String(value).startsWith('http') || String(value).startsWith('/') ? value : '/assets/documents/' + value) : '';
    box.append(el('div', { class: 'noimg' }, ic('file')), el('div', {},
      el('p', {}, href ? el('a', { href, target: '_blank', rel: 'noopener' }, String(value).split('/').pop()) : 'No file uploaded'),
      el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
        const f = await chooseFile('application/pdf'); if (!f) return;
        try { toast('Uploading…'); value = await uploadFile(f); set(value); draw(); toast('Uploaded'); }
        catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, ic('upload'), value ? 'Replace PDF' : 'Upload a PDF')));
  };
  draw();
  return box;
}

function renderYoutube(def, value, set, parent) {
  const i = el('input', { type: 'text', value: value || '', placeholder: 'Paste a YouTube link (normal video or Shorts)' });
  const note = el('p', { class: 'hint' }, parent && parent.youtube_id ? 'Video id: ' + parent.youtube_id : '');
  i.addEventListener('input', () => {
    const id = ytId(i.value);
    set(i.value);
    if (parent) { parent.youtube_id = id; parent.platform = 'YouTube'; }
    note.textContent = id ? 'Video id: ' + id : (i.value ? 'That does not look like a YouTube link.' : '');
  });
  return el('div', {}, i, note);
}

function uniqueSlug(base, list, self) {
  let s = slugify(base) || 'item', n = 2; const root = s;
  while (list.some(x => x !== self && x.slug === s)) s = root + '-' + n++;
  return s;
}

const cleanPrivate = o => JSON.parse(JSON.stringify(o, (k, v) => (typeof k === 'string' && k.startsWith('_') ? undefined : v)));

function initials(s) { return String(s || '·').replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase(); }

function recThumb(def, rec) {
  const v = def.view || {}, box = el('div', { class: 'rec__thumb' + (v.logo ? ' rec__thumb--logo' : '') });
  let src = '';
  if (v.img) src = mediaUrl(rec[v.img]) || (v.imgDefault ? v.imgDefault(rec) : '');
  else if (v.photoMap) { const k = (getVar(v.photoMap) || {})[rec.slug]; src = k ? photoThumb(k) : ''; }
  else if (v.ytThumb && rec.youtube_id) src = 'https://i.ytimg.com/vi/' + rec.youtube_id + '/mqdefault.jpg';
  if (src) { const im = el('img', { src, alt: '', loading: 'lazy' }); im.addEventListener('error', () => { im.remove(); box.textContent = initials(rec[def.itemTitle || 'name']); }); box.append(im); }
  else if (v.page) box.append(ic('layout'));
  else box.textContent = initials(rec[def.itemTitle || 'name']);
  return box;
}

function renderRecords(def, list, set) {
  list = clone(list);
  const wrap = el('div', {});
  const commit = () => set(cleanPrivate(list));
  const titleKey = def.itemTitle || 'name';
  let q = '', dragFrom = null;
  const bar = el('div', { class: 'recbar' });
  const holder = el('div', {});
  wrap.append(bar, holder);

  function rekeyMaps(oldSlug, newSlug) {
    (def.fields || []).filter(f => f.k && f.k.startsWith('@')).forEach(f => {
      const mapName = f.k.slice(1), m = clone(getVar(mapName) || {});
      if (oldSlug && m[oldSlug]) { m[newSlug] = m[oldSlug]; delete m[oldSlug]; setVar(mapName, m); }
    });
  }

  const redraw = () => {
    bar.innerHTML = '';
    if (list.length > 6) {
      const s = el('input', { type: 'text', placeholder: 'Search this list…', value: q });
      s.addEventListener('input', () => { q = s.value.toLowerCase(); holder.querySelectorAll('details.rec').forEach(d => d.hidden = q && !d.dataset.s.includes(q)); });
      bar.append(el('div', { style: 'position:relative' }, s));
    }
    if (list.length > 2) bar.append(
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => holder.querySelectorAll('details.rec').forEach(d => d.open = true) }, 'Expand all'),
      el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => holder.querySelectorAll('details.rec').forEach(d => d.open = false) }, 'Collapse all'));
    bar.hidden = !bar.children.length;

    holder.innerHTML = '';
    if (!list.length) holder.append(el('div', { class: 'empty' }, ic('folder'), 'Nothing here yet.'));
    list.forEach((rec, i) => {
      const view = def.view || {};
      const titleEl = el('b', {}, rec[titleKey] || '(untitled)');
      const subEl = el('span', {}, view.sub ? String(rec[view.sub] || '').slice(0, 110) : '');
      const sum = el('summary', {},
        def.fixed ? null : el('span', { class: 'rec__grip', title: 'Drag to reorder' }, ic('grip')),
        recThumb(def, rec), el('div', { class: 'rec__t' }, titleEl, subEl), ic('chev', 'rec__chev'));
      const body = el('div', { class: 'rec__body' });
      (def.fields || []).forEach(f => {
        let node;
        if (f.k && f.k.startsWith('@')) {
          const mapName = f.k.slice(1);
          const cur = () => (getVar(mapName) || {})[rec.slug];
          const pb = el('div', { class: 'drop' });
          const drawP = () => {
            pb.innerHTML = '';
            const k = cur();
            pb.append(k ? el('img', { src: photoThumb(k), alt: '' }) : el('div', { class: 'noimg' }, ic('image')),
              el('div', {}, el('p', {}, k ? (library()[k] || {}).alt || k : 'Using the default photograph'),
                el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
                  if (!rec.slug) { toast('Give it a title first.', true); return; }
                  const choice = await pickPhoto(cur()); if (!choice) return;
                  const m = clone(getVar(mapName) || {}); m[rec.slug] = choice; setVar(mapName, m); drawP();
                } }, ic('image'), k ? 'Change photograph' : 'Choose a photograph')));
          };
          drawP(); node = pb;
        } else {
          node = renderField(f, rec[f.k], v => {
            rec[f.k] = v;
            if (def.slugFrom === f.k && (!rec.slug || rec.slug.startsWith('new-') || rec._autoSlug)) {
              const old = rec.slug; rec.slug = uniqueSlug(v, list, rec); rec._autoSlug = true; rekeyMaps(old, rec.slug);
            }
            if (f.k === titleKey) { titleEl.textContent = rec[titleKey] || '(untitled)'; }
            if (view.sub && f.k === view.sub) subEl.textContent = String(v || '').slice(0, 110);
            commit();
          }, rec);
        }
        body.append(field(f.l, node, f.hint));
      });
      const tools = el('span', { class: 'rec__tools' });
      if (!def.fixed) tools.append(
        el('button', { class: 'iconbtn', type: 'button', title: 'Move up', disabled: i === 0 || null, onclick: e => { e.preventDefault(); [list[i - 1], list[i]] = [list[i], list[i - 1]]; commit(); redraw(); } }, ic('up')),
        el('button', { class: 'iconbtn', type: 'button', title: 'Move down', disabled: i === list.length - 1 || null, onclick: e => { e.preventDefault(); [list[i + 1], list[i]] = [list[i], list[i + 1]]; commit(); redraw(); } }, ic('down')),
        el('button', { class: 'iconbtn iconbtn--danger', type: 'button', title: 'Delete', onclick: async e => { e.preventDefault(); if (await confirmDialog('Delete "' + (rec[titleKey] || 'this item') + '"? You can still bring an earlier version back from the home screen.', 'Delete', true)) { list.splice(i, 1); commit(); redraw(); } } }, ic('trash')));
      sum.append(tools);
      const det = el('details', { class: 'rec', open: (rec._new) ? true : null, 'data-s': ((rec[titleKey] || '') + ' ' + (rec[view.sub] || '')).toLowerCase() }, sum, body);
      if (!def.fixed) {
        det.addEventListener('dragstart', e => { dragFrom = i; det.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; });
        det.addEventListener('dragend', () => { det.classList.remove('is-drag'); holder.querySelectorAll('.is-over').forEach(x => x.classList.remove('is-over')); });
        det.addEventListener('dragover', e => { if (dragFrom == null) return; e.preventDefault(); det.classList.add('is-over'); });
        det.addEventListener('dragleave', () => det.classList.remove('is-over'));
        det.addEventListener('drop', e => { e.preventDefault(); if (dragFrom == null || dragFrom === i) return; const [m] = list.splice(dragFrom, 1); list.splice(i, 0, m); dragFrom = null; commit(); redraw(); });
        const grip = sum.querySelector('.rec__grip');
        grip.addEventListener('mousedown', () => det.setAttribute('draggable', 'true'));
        grip.addEventListener('mouseup', () => det.removeAttribute('draggable'));
        det.addEventListener('dragend', () => det.removeAttribute('draggable'));
      }
      holder.append(det);
    });
    if (!def.fixed && def.add) {
      holder.append(el('button', { class: 'addbtn', type: 'button', onclick: () => {
        const n = clone(def.add); if ('slug' in n) n.slug = 'new-' + Date.now().toString(36); n._new = true;
        list.push(n); commit(); redraw();
        const last = holder.querySelector('details.rec:last-of-type'); if (last) last.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } }, ic('plus'), def.addLabel || 'Add'));
      if (def.sortHint) holder.append(el('p', { class: 'hint' }, def.sortHint));
    }
  };
  redraw();
  return wrap;
}

function renderRows(def, rows, set) {
  rows = clone(rows);
  const wrap = el('div', {});
  const commit = () => set(clone(rows));
  const ti = def.itemTitle != null ? def.itemTitle : 0;
  let dragFrom = null;
  const redraw = () => {
    wrap.innerHTML = '';
    if (!rows.length) wrap.append(el('div', { class: 'empty' }, ic('folder'), 'Nothing here yet.'));
    rows.forEach((row, i) => {
      const label = () => { const v = row[ti]; return (Array.isArray(v) ? v[0] : v) || '(empty)'; };
      const sum = el('summary', {},
        def.fixed ? null : el('span', { class: 'rec__grip', title: 'Drag to reorder' }, ic('grip')),
        el('div', { class: 'rec__thumb' }, String(i + 1)), el('div', { class: 'rec__t' }, el('b', {}, String(label()).slice(0, 90))), ic('chev', 'rec__chev'));
      const body = el('div', { class: 'rec__body' });
      def.cols.forEach(c => {
        body.append(field(c.l, renderField(c, row[c.k], v => { row[c.k] = v; if (c.k === ti) sum.querySelector('b').textContent = String(label()).slice(0, 90); commit(); }, row)));
      });
      const tools = el('span', { class: 'rec__tools' });
      if (!def.fixed) tools.append(
        el('button', { class: 'iconbtn', type: 'button', title: 'Move up', disabled: i === 0 || null, onclick: e => { e.preventDefault(); [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; commit(); redraw(); } }, ic('up')),
        el('button', { class: 'iconbtn', type: 'button', title: 'Move down', disabled: i === rows.length - 1 || null, onclick: e => { e.preventDefault(); [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; commit(); redraw(); } }, ic('down')),
        el('button', { class: 'iconbtn iconbtn--danger', type: 'button', title: 'Delete', onclick: async e => { e.preventDefault(); if (await confirmDialog('Delete "' + label() + '"?', 'Delete', true)) { rows.splice(i, 1); commit(); redraw(); } } }, ic('trash')));
      sum.append(tools);
      const det = el('details', { class: 'rec' }, sum, body);
      if (!def.fixed) {
        det.addEventListener('dragstart', () => { dragFrom = i; det.classList.add('is-drag'); });
        det.addEventListener('dragend', () => { det.classList.remove('is-drag'); det.removeAttribute('draggable'); });
        det.addEventListener('dragover', e => { if (dragFrom == null) return; e.preventDefault(); det.classList.add('is-over'); });
        det.addEventListener('dragleave', () => det.classList.remove('is-over'));
        det.addEventListener('drop', e => { e.preventDefault(); if (dragFrom == null || dragFrom === i) return; const [m] = rows.splice(dragFrom, 1); rows.splice(i, 0, m); dragFrom = null; commit(); redraw(); });
        const grip = sum.querySelector('.rec__grip');
        grip.addEventListener('mousedown', () => det.setAttribute('draggable', 'true'));
        grip.addEventListener('mouseup', () => det.removeAttribute('draggable'));
      }
      wrap.append(det);
    });
    if (!def.fixed) {
      wrap.append(el('button', { class: 'addbtn', type: 'button', onclick: () => {
        rows.push(def.add ? clone(def.add) : def.cols.map(c => c.t === 'strings' ? [''] : '')); commit(); redraw();
        const last = wrap.querySelector('details.rec:last-of-type'); if (last) { last.open = true; last.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      } }, ic('plus'), def.addLabel || 'Add'));
      if (def.sortHint) wrap.append(el('p', { class: 'hint' }, def.sortHint));
    }
  };
  redraw();
  return wrap;
}

function renderObject(def, obj, set) {
  obj = clone(obj);
  const wrap = el('div', {});
  (def.fields || []).forEach(f => {
    wrap.append(field(f.l, renderField(f, obj[f.k], v => { obj[f.k] = v; set(clone(obj)); }, obj), f.hint));
  });
  return wrap;
}

function renderObjMap(def, map, set) {
  map = clone(map);
  const wrap = el('div', {});
  Object.keys(map).forEach(k => {
    const body = el('div', { class: 'rec__body' });
    def.fields.forEach(f => body.append(field(f.l, renderField(f, map[k][f.k], v => { map[k][f.k] = v; set(clone(map)); }, map[k]))));
    wrap.append(el('details', { class: 'rec', open: true }, el('summary', {}, el('div', { class: 'rec__thumb' }, k), el('div', { class: 'rec__t' }, el('b', {}, k + ' account'))), body));
  });
  return wrap;
}

/* Fallback: infer a form from the shape of a value that has no explicit schema. */
function inferDef(v) {
  if (typeof v === 'string') return { t: v.length > 70 || v.includes('\n') ? 'long' : 'text', k: '', l: '' };
  if (Array.isArray(v)) {
    if (!v.length || typeof v[0] === 'string') return { t: 'strings', k: '', l: '' };
    if (Array.isArray(v[0])) return { t: 'rows', k: '', l: '', cols: v[0].map((x, i) => Array.isArray(x) ? { k: i, l: 'Column ' + (i + 1), t: 'strings' } : { k: i, l: 'Column ' + (i + 1), t: String(x).length > 70 ? 'long' : 'text' }), itemTitle: 0 };
    if (typeof v[0] === 'object') return { t: 'records', k: '', l: '', itemTitle: Object.keys(v[0])[0], fields: Object.entries(v[0]).filter(([, x]) => typeof x === 'string' || Array.isArray(x) && (!x.length || typeof x[0] === 'string')).map(([k, x]) => Array.isArray(x) ? { k, l: k, t: 'strings' } : { k, l: k, t: String(x).length > 70 ? 'long' : 'text' }), add: null, fixed: false };
  }
  if (v && typeof v === 'object') return { t: 'object', k: '', l: '', fields: Object.entries(v).filter(([, x]) => typeof x === 'string').map(([k, x]) => ({ k, l: k, t: String(x).length > 70 ? 'long' : 'text' })) };
  return null;
}
