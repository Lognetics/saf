/* UI building blocks: toasts, dialogs, the photo picker and the schema-driven form renderer. */

function toast(msg, isErr) {
  const t = el('div', { class: 'toast' + (isErr ? ' toast--err' : '') }, msg);
  $('#toast-root').append(t);
  setTimeout(() => t.remove(), isErr ? 7000 : 3500);
}

function openModal(title, body, opts) {
  opts = opts || {};
  const root = $('#modal-root');
  const box = el('div', { class: 'modal__box' + (opts.small ? ' modal__box--sm' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    el('div', { class: 'modal__head' }, el('h2', { style: 'margin:0;flex:1' }, title),
      el('button', { class: 'btn btn--sm', type: 'button', onclick: () => close(null) }, 'Close')),
    body);
  const wrap = el('div', { class: 'modal', onclick: e => { if (e.target === wrap) close(null); } }, box);
  let resolve; const done = new Promise(r => resolve = r);
  function close(v) { wrap.remove(); resolve(v); }
  root.append(wrap);
  const first = box.querySelector('input,textarea,select,button.btn--primary'); if (first) first.focus();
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

/* ---------- photo picker ---------- */
function pickPhoto(current) {
  const lib = library();
  const grid = el('div', { class: 'photos' });
  const m = openModal('Choose a photograph', el('div', {},
    el('p', { class: 'muted' }, 'Pick a photograph from the library, or upload a new one.'),
    el('div', { class: 'row', style: 'margin-bottom:1rem' },
      el('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
        const f = await chooseFile('image/*'); if (!f) return;
        const alt = await promptDialog('Describe the photograph', 'A short description for people who cannot see it (for example "Children reading together in a classroom")', '');
        if (alt === null) return;
        try { toast('Uploading…'); const url = await uploadFile(f); m.close(addLibraryPhoto(url, alt)); }
        catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, 'Upload a new photograph')),
    grid));
  for (const [key, p] of Object.entries(lib)) {
    grid.append(el('button', { class: 'photo' + (key === current ? ' is-sel' : ''), type: 'button', onclick: () => m.close(key), title: p.alt || key },
      el('img', { src: photoThumb(key), alt: '', loading: 'lazy' }), el('span', {}, (p.alt || key).slice(0, 60))));
  }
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

/* ---------- form renderer ---------- */
function autosize(t) { t.style.height = 'auto'; t.style.height = Math.min(600, Math.max(76, t.scrollHeight + 2)) + 'px'; }

function field(label, node, hint) {
  return el('div', { class: 'field' }, label ? el('span', { class: 'lab' }, label) : null, node, hint ? el('p', { class: 'hint' }, hint) : null);
}

function previewSrc(def, rec, value) {
  if (value && (String(value).startsWith('http') || String(value).startsWith('/'))) return value;
  if (def.k === 'photo' && rec && rec.slug) return `/assets/img/people/${rec.slug}.jpg`;
  if (def.k === 'logo' && value) return `/assets/img/partners/${value}`;
  if (def.k === 'thumb' && rec && rec.youtube_id) return `/assets/img/video/${rec.youtube_id}.jpg`;
  return '';
}

function ytId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:shorts\/|watch\?v=|embed\/))([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : '';
}

/* Render one value. `set(newValue)` is called on every change. `parent` is the record or object it sits in. */
function renderField(def, value, set, parent) {
  const t = def.t;
  if (t === 'text' || t === 'url') {
    const i = el('input', { type: t === 'url' ? 'url' : 'text', value: value == null ? '' : value, readonly: def.readonly || null });
    i.addEventListener('input', () => set(i.value));
    return i;
  }
  if (t === 'number') {
    const i = el('input', { type: 'number', value: value == null ? '' : value, step: 'any' });
    i.addEventListener('input', () => set(i.value === '' ? null : Number(i.value)));
    return i;
  }
  if (t === 'date') {
    const i = el('input', { type: 'date', value: value || '' });
    i.addEventListener('input', () => set(i.value));
    return i;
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
    return el('div', { class: 'row' }, opts.map(([v, l]) => {
      const c = el('input', { type: 'checkbox', checked: cur.has(v) });
      c.addEventListener('change', () => { c.checked ? cur.add(v) : cur.delete(v); set(opts.map(o => o[0]).filter(x => cur.has(x))); });
      return el('label', { style: 'display:flex;gap:.35rem;font-weight:500;align-items:center' }, c, l);
    }));
  }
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

function renderStrings(list, set, def) {
  list = list.slice();
  const wrap = el('div', { class: 'list' });
  const redraw = () => {
    wrap.innerHTML = '';
    list.forEach((s, i) => {
      const a = el('textarea', { style: 'min-height:60px' }, s);
      a.addEventListener('input', () => { list[i] = a.value; set(list.slice()); autosize(a); });
      setTimeout(() => autosize(a), 0);
      wrap.append(el('div', { class: 'list__item' }, a, el('div', { class: 'list__btns' },
        el('button', { class: 'iconbtn', type: 'button', title: 'Move up', disabled: i === 0 || null, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; set(list.slice()); redraw(); } }, '↑'),
        el('button', { class: 'iconbtn', type: 'button', title: 'Move down', disabled: i === list.length - 1 || null, onclick: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; set(list.slice()); redraw(); } }, '↓'),
        el('button', { class: 'iconbtn', type: 'button', title: 'Remove', onclick: () => { list.splice(i, 1); set(list.slice()); redraw(); } }, '×'))));
    });
    wrap.append(el('div', {}, el('button', { class: 'btn btn--sm', type: 'button', onclick: () => { list.push(''); set(list.slice()); redraw(); } }, '+ Add')));
  };
  redraw();
  return wrap;
}

function renderImage(def, value, set, parent) {
  const box = el('div', { class: 'imgfield' });
  const draw = () => {
    box.innerHTML = '';
    const src = previewSrc(def, parent, value);
    box.append(src ? el('img', { src, alt: '', class: def.k === 'logo' ? 'contain' : '' }) : el('div', { class: 'noimg' }, 'No picture'));
    box.append(el('div', {},
      el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
        const f = await chooseFile('image/*'); if (!f) return;
        try { toast('Uploading…'); const url = await uploadFile(f, { maxSide: def.k === 'logo' ? 1200 : 1800 });
          value = url; set(url); if (def.logoFlag && parent) { parent[def.logoFlag] = true; } draw(); toast('Uploaded'); }
        catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, value ? 'Replace picture' : 'Upload a picture'),
      value ? el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { value = null; set(null); if (def.logoFlag && parent) parent[def.logoFlag] = null; draw(); } }, 'Remove') : null));
  };
  draw();
  return box;
}

function renderFile(def, value, set) {
  const box = el('div', { class: 'row' });
  const draw = () => {
    box.innerHTML = '';
    const href = value ? (String(value).startsWith('http') || String(value).startsWith('/') ? value : '/assets/documents/' + value) : '';
    box.append(href ? el('a', { href, target: '_blank', rel: 'noopener' }, String(value).split('/').pop()) : el('span', { class: 'muted' }, 'No file'),
      el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
        const f = await chooseFile('application/pdf'); if (!f) return;
        try { toast('Uploading…'); value = await uploadFile(f); set(value); draw(); toast('Uploaded'); }
        catch (e) { toast('Upload failed: ' + (e.message || e), true); }
      } }, value ? 'Replace PDF' : 'Upload a PDF'));
  };
  draw();
  return box;
}

function renderYoutube(def, value, set, parent) {
  const i = el('input', { type: 'url', value: value || '', placeholder: 'https://www.youtube.com/watch?v=…  or  https://youtu.be/…  or a Shorts link' });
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

function renderRecords(def, list, set, topVar) {
  list = clone(list);
  const wrap = el('div', {});
  const commit = () => set(cleanPrivate(list));
  const redraw = () => {
    wrap.innerHTML = '';
    list.forEach((rec, i) => {
      const title = () => (rec[def.itemTitle || 'name'] || '(untitled)');
      const sum = el('summary', {}, el('span', { class: 'rt' }, title()));
      const body = el('div', { class: 'rec__body' });
      (def.fields || []).forEach(f => {
        let node;
        if (f.k && f.k.startsWith('@')) {
          const mapName = f.k.slice(1);
          const cur = () => (getVar(mapName) || {})[rec.slug];
          const pb = el('div', { class: 'imgfield' });
          const drawP = () => {
            pb.innerHTML = '';
            const k = cur();
            pb.append(k ? el('img', { src: photoThumb(k), alt: '' }) : el('div', { class: 'noimg' }, 'Default'),
              el('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
                if (!rec.slug) { toast('Give it a title first.', true); return; }
                const choice = await pickPhoto(cur()); if (!choice) return;
                const m = clone(getVar(mapName) || {}); m[rec.slug] = choice; setVar(mapName, m); drawP();
              } }, k ? 'Change photograph' : 'Choose a photograph'));
          };
          drawP(); node = pb;
        } else {
          node = renderField(f, rec[f.k], v => {
            rec[f.k] = v;
            if (def.slugFrom === f.k && (!rec.slug || rec.slug.startsWith('new-') || rec._autoSlug)) {
              const old = rec.slug; rec.slug = uniqueSlug(v, list, rec); rec._autoSlug = true;
              rekeyMaps(old, rec.slug);
            }
            if (f.k === (def.itemTitle || 'name')) sum.querySelector('.rt').textContent = title();
            commit();
          }, rec);
        }
        body.append(field(f.l, node, f.hint));
      });
      const tools = el('span', { class: 'rec__tools' });
      if (!def.fixed) {
        tools.append(
          el('button', { class: 'iconbtn', type: 'button', title: 'Move up', disabled: i === 0 || null, onclick: e => { e.preventDefault(); [list[i - 1], list[i]] = [list[i], list[i - 1]]; commit(); redraw(); } }, '↑'),
          el('button', { class: 'iconbtn', type: 'button', title: 'Move down', disabled: i === list.length - 1 || null, onclick: e => { e.preventDefault(); [list[i + 1], list[i]] = [list[i], list[i + 1]]; commit(); redraw(); } }, '↓'),
          el('button', { class: 'iconbtn', type: 'button', title: 'Delete', onclick: async e => { e.preventDefault(); if (await confirmDialog('Delete "' + title() + '"? You can still restore an earlier version from the dashboard.', 'Delete', true)) { list.splice(i, 1); commit(); redraw(); } } }, '🗑'));
      }
      sum.append(tools);
      wrap.append(el('details', { class: 'rec', open: (list.length === 1 || rec._new) ? true : null }, sum, body));
    });
    if (!def.fixed && def.add) {
      wrap.append(el('button', { class: 'btn', type: 'button', onclick: () => {
        const n = clone(def.add); if ('slug' in n) n.slug = 'new-' + Date.now().toString(36); n._new = true;
        list.push(n); commit(); redraw();
      } }, '+ ' + (def.addLabel || 'Add')));
      if (def.sortHint) wrap.append(el('p', { class: 'hint' }, def.sortHint));
    }
  };
  function rekeyMaps(oldSlug, newSlug) {
    (def.fields || []).filter(f => f.k && f.k.startsWith('@')).forEach(f => {
      const mapName = f.k.slice(1), m = clone(getVar(mapName) || {});
      if (oldSlug && m[oldSlug]) { m[newSlug] = m[oldSlug]; delete m[oldSlug]; setVar(mapName, m); }
    });
  }
  redraw();
  return wrap;
}

function renderRows(def, rows, set) {
  rows = clone(rows);
  const wrap = el('div', {});
  const commit = () => set(clone(rows));
  const redraw = () => {
    wrap.innerHTML = '';
    rows.forEach((row, i) => {
      const ti = def.itemTitle != null ? def.itemTitle : 0;
      const label = () => { const v = row[ti]; return (Array.isArray(v) ? v[0] : v) || '(empty)'; };
      const sum = el('summary', {}, el('span', { class: 'rt' }, String(label()).slice(0, 90)));
      const body = el('div', { class: 'rec__body' });
      def.cols.forEach(c => {
        body.append(field(c.l, renderField(c, row[c.k], v => { row[c.k] = v; if (c.k === ti) sum.querySelector('.rt').textContent = String(label()).slice(0, 90); commit(); }, row)));
      });
      const tools = el('span', { class: 'rec__tools' });
      if (!def.fixed) tools.append(
        el('button', { class: 'iconbtn', type: 'button', title: 'Move up', disabled: i === 0 || null, onclick: e => { e.preventDefault(); [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; commit(); redraw(); } }, '↑'),
        el('button', { class: 'iconbtn', type: 'button', title: 'Move down', disabled: i === rows.length - 1 || null, onclick: e => { e.preventDefault(); [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; commit(); redraw(); } }, '↓'),
        el('button', { class: 'iconbtn', type: 'button', title: 'Delete', onclick: async e => { e.preventDefault(); if (await confirmDialog('Delete "' + label() + '"?', 'Delete', true)) { rows.splice(i, 1); commit(); redraw(); } } }, '🗑'));
      sum.append(tools);
      wrap.append(el('details', { class: 'rec' }, sum, body));
    });
    if (!def.fixed) {
      wrap.append(el('button', { class: 'btn', type: 'button', onclick: () => {
        const n = def.add ? clone(def.add) : def.cols.map(c => c.t === 'strings' ? [''] : '');
        rows.push(n); commit(); redraw();
        const last = wrap.querySelector('details:last-of-type'); if (last) last.open = true;
      } }, '+ ' + (def.addLabel || 'Add')));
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
    wrap.append(el('details', { class: 'rec', open: true }, el('summary', {}, k), body));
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
