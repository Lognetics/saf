/* Core: state, the draft document, saving, publishing and uploads. */

const Cfg = window.PORTAL_CONFIG || {};
let sb = null;

const emptyDoc = () => ({ data: {}, texts: {}, images: {}, seo: {}, links: {} });
const State = {
  user: null, role: null, seed: {}, site: { pages: [], photos: {}, seo: {}, orphans: {}, usedVars: [] }, catalog: {}, linkCatalog: {},
  draft: emptyDoc(), published: emptyDoc(), dirty: false, saving: false, saveTimer: null, history: [], lastSaved: null,
};

const clone = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/* ---------- tiny DOM helper ---------- */
function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else if (k === 'checked') n.checked = !!v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return n;
}
const $ = (s, c) => (c || document).querySelector(s);
const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

/* ---------- draft document ---------- */
function getVar(name) {
  const d = State.draft.data;
  return d[name] !== undefined ? d[name] : State.seed[name];
}
function setVar(name, value) {
  if (same(value, State.seed[name])) delete State.draft.data[name];
  else State.draft.data[name] = clone(value);
  touch();
}
function isChanged(name) { return State.draft.data[name] !== undefined; }
function resetVar(name) { delete State.draft.data[name]; touch(); }

function touch() {
  State.dirty = true;
  updateStatus();
  clearTimeout(State.saveTimer);
  State.saveTimer = setTimeout(() => saveDraft(true), 3000);
}

function diffCount(a, b) {
  let n = 0;
  for (const part of ['data', 'texts', 'images', 'seo', 'links']) {
    const keys = new Set([...Object.keys(a[part] || {}), ...Object.keys(b[part] || {})]);
    for (const k of keys) if (!same((a[part] || {})[k], (b[part] || {})[k])) n++;
  }
  return n;
}
const unpublishedCount = () => diffCount(State.draft, State.published);

function updateStatus() {
  const st = $('#status');
  if (!st) return;
  const n = unpublishedCount();
  const label = State.saving ? 'Saving…' : State.dirty ? 'Saving soon…' : n ? n + ' change' + (n === 1 ? '' : 's') + ' to publish' : 'All published';
  st.className = 'status' + (State.saving || State.dirty ? ' is-saving' : n ? ' is-pending' : '');
  $('span', st).textContent = label;
  const pub = $('#btn-publish');
  if (pub) {
    pub.disabled = n === 0 && !State.dirty;
    const b = $('.badge', pub);
    if (b) { b.textContent = n; b.hidden = !n; }
  }
  const dot = $('#nav-dot'); if (dot) dot.hidden = !n;
}

/* ---------- Supabase ---------- */
function initClient() {
  if (!Cfg.supabaseUrl || !Cfg.supabaseKey) return null;
  sb = window.supabase.createClient(Cfg.supabaseUrl, Cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  return sb;
}

async function fetchJson(path) {
  const r = await fetch(path + '?v=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not load ' + path);
  return r.json();
}

async function loadAll() {
  const [seed, site, catalog, linkCatalog] = await Promise.all([fetchJson('/admin/seed.json'), fetchJson('/admin/site.json'), fetchJson('/admin/catalog.json'), fetchJson('/admin/links.json').catch(() => ({}))]);
  State.seed = seed; State.site = site; State.catalog = catalog; State.linkCatalog = linkCatalog;
  const { data: rows, error } = await sb.from('site_content').select('id,data,updated_at,updated_by');
  if (error) throw error;
  const byId = Object.fromEntries((rows || []).map(r => [r.id, r]));
  const norm = d => Object.assign(emptyDoc(), d || {});
  State.published = norm(byId.published && byId.published.data);
  State.draft = byId.draft ? norm(byId.draft.data) : clone(State.published);
  State.publishedAt = byId.published && byId.published.updated_at;
  State.dirty = false;
  await loadHistory();
  updateStatus();
}

async function loadHistory() {
  const { data } = await sb.from('site_history').select('id,published_at,published_by,note').order('published_at', { ascending: false }).limit(30);
  State.history = data || [];
}

async function saveDraft(quiet) {
  if (State.saving) { State.dirty = true; return; }
  clearTimeout(State.saveTimer);
  State.saving = true; updateStatus();
  try {
    const { error } = await sb.from('site_content').upsert({ id: 'draft', data: State.draft, updated_by: State.user.email, updated_at: new Date().toISOString() });
    if (error) throw error;
    State.dirty = false; State.lastSaved = Date.now();
    if (!quiet) toast('Draft saved');
  } catch (e) {
    toast('Could not save: ' + (e.message || e), true);
  } finally {
    State.saving = false; updateStatus();
  }
}

async function api(name, body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch('/api/' + name + '/', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session ? session.access_token : '') }, body: JSON.stringify(body || {}) });
  let j = {}; try { j = await r.json(); } catch (_) {}
  if (!r.ok || j.error) throw new Error(j.error || ('Request failed (' + r.status + ')'));
  return j;
}

async function publish(note) {
  await saveDraft(true);
  if (State.dirty) throw new Error('The draft could not be saved, so nothing was published.');
  const data = await api('publish', { note: note || '' });
  State.published = clone(State.draft);
  await loadHistory();
  updateStatus();
  return data;
}

async function restoreHistory(id) {
  const { data, error } = await sb.from('site_history').select('data').eq('id', id).single();
  if (error) throw error;
  State.draft = Object.assign(emptyDoc(), data.data);
  touch();
}

/* ---------- uploads ---------- */
async function shrinkImage(file, maxSide) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { blob: file, ext: (file.name.split('.').pop() || 'bin').toLowerCase(), type: file.type };
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const png = file.type === 'image/png' && file.size < 1.5e6;
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(bmp, 0, 0, w, h);
  const type = png ? 'image/png' : 'image/jpeg';
  const blob = await new Promise(r => c.toBlob(r, type, 0.86));
  return { blob, ext: png ? 'png' : 'jpg', type };
}

async function uploadFile(file, opts) {
  opts = opts || {};
  const isPdf = file.type === 'application/pdf';
  const max = (file.size > 50e6) ? 0 : 1;
  if (!max) throw new Error('That file is larger than 50 MB.');
  let blob = file, ext, type = file.type;
  if (isPdf) ext = 'pdf';
  else { const r = await shrinkImage(file, opts.maxSide || 2400); blob = r.blob; ext = r.ext; type = r.type; }
  const base = slugify(file.name.replace(/\.[^.]+$/, '')) || 'file';
  const path = `uploads/${Date.now()}-${base}.${ext}`;
  const { error } = await sb.storage.from(Cfg.bucket || 'media').upload(path, blob, { contentType: type, upsert: false });
  if (error) throw error;
  return sb.storage.from(Cfg.bucket || 'media').getPublicUrl(path).data.publicUrl;
}

/* ---------- photo library ---------- */
const library = () => getVar('PHOTOS') || {};
function photoThumb(key) {
  const p = library()[key];
  if (p && p.url) return p.url;
  const s = State.site.photos[key];
  return s ? s.thumb : '';
}
function addLibraryPhoto(url, alt) {
  const lib = clone(library());
  let key = 'u-' + (slugify(alt) || 'photo');
  let n = 2; const base = key;
  while (lib[key]) key = base + '-' + n++;
  lib[key] = { url, alt: alt || '', focus: 'center', tags: [] };
  setVar('PHOTOS', lib);
  return key;
}

/* ---------- text and image overrides (visual editor) ---------- */
const texts = () => State.draft.texts;
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
function textOverride(url, key) { return texts()[key + '@' + url] || texts()[key] || null; }
function setTextOverride(url, key, html, scope, originalHtml) {
  delete texts()[key + '@' + url];
  const pageKey = key + '@' + url;
  if (norm(html) === norm(originalHtml)) { delete texts()[key]; touch(); return; }
  if (scope === 'page') texts()[pageKey] = { html };
  else { texts()[key] = { html }; }
  touch();
}
function clearTextOverride(url, key) { delete texts()[key + '@' + url]; delete texts()[key]; touch(); }
function pagesWithText(key) { return Object.entries(State.catalog).filter(([, v]) => v.some(b => b.k === key)).map(([u]) => u); }
function setImageOverride(slot, photoKey, original) {
  if (!photoKey || photoKey === original) delete State.draft.images[slot];
  else State.draft.images[slot] = photoKey;
  touch();
}
function seoFor(url) {
  const base = State.site.seo[url] || {};
  return Object.assign({}, base, State.draft.seo[url] || {});
}
function setSeo(url, title, description) {
  const base = State.site.seo[url] || {};
  const o = {};
  if (title && title !== base.title) o.title = title;
  if (description && description !== base.description) o.description = description;
  if (Object.keys(o).length) State.draft.seo[url] = o; else delete State.draft.seo[url];
  touch();
}


/* ---------- button and link overrides ---------- */
function linkOverride(url, key) { return State.draft.links[key + '@' + url] || State.draft.links[key] || null; }
function setLinkOverride(url, key, text, href, scope, original) {
  delete State.draft.links[key + '@' + url]; delete State.draft.links[key];
  const o = {};
  if (text && text !== original.label) o.text = text;
  if (href && href !== original.href) o.href = href;
  if (Object.keys(o).length) State.draft.links[scope === 'page' ? key + '@' + url : key] = o;
  touch();
}
function clearLinkOverride(url, key) { delete State.draft.links[key + '@' + url]; delete State.draft.links[key]; touch(); }
function pagesWithLink(key) { return Object.entries(State.linkCatalog).filter(([, v]) => v.some(b => b.k === key)).map(([u]) => u); }

/* ---------- icons (outline set) ---------- */
const ICON_PATHS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18"/><path d="M9 9.5V20"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6"/><path d="M17.5 14.2A6 6 0 0 1 21 20"/>',
  handshake: '<path d="m11 7 2.4 1.7a1.6 1.6 0 0 0 2.2-.4L17 6.3"/><path d="m3 11 4-4 4 1"/><path d="m21 11-4-4"/><path d="M3 11l5.5 5.5a2 2 0 0 0 2.8 0l.7-.7"/><path d="m21 11-6 6a2 2 0 0 1-2.8 0l-1-1"/>',
  news: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M19 9h2v9a2 2 0 0 1-2 2"/><path d="M8.5 8h6M8.5 12h6M8.5 16h4"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10.5 9.5 4.5 2.5-4.5 2.5z"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M3 20h18"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h7z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.8v.1"/>',
  heart: '<path d="M12 20.3 4.6 13a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9A4.6 4.6 0 1 1 19.4 13z"/>',
  phone: '<path d="M6.4 3.5h3l1.5 4-2 1.4a12 12 0 0 0 5.7 5.7l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.4 5.7a2 2 0 0 1 2-2.2z"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><path d="M7 15h3"/>',
  shield: '<path d="M12 3 4.5 6v6c0 4.6 3.1 8.2 7.5 9.2 4.4-1 7.5-4.6 7.5-9.2V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
  up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>', chev: '<path d="m9 6 6 6-6 6"/>',
  grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m15.8 15.8 4.4 4.4"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5.5-5 4 3.5 3-2.5L21 17"/>',
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3.5h16V16"/>',
  file: '<path d="M14 3H7a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V7.5z"/><path d="M14 3v4.5h4.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  external: '<path d="M14 4h6v6"/><path d="m20 4-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><path d="M8 20v-6h8v6"/>',
  send: '<path d="m4 12 16-8-5.5 16-2.8-6.7z"/><path d="m11.7 13.3 4-4"/>',
  undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8"/><path d="m16 7 3 3"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  map: '<path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  logout: '<path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 6.5 3 3"/>',
  alert: '<path d="M12 3.6 2.8 19.5h18.4z"/><path d="M12 10v4.2"/><path d="M12 17v.1"/>',
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H10l2 2.5h7.5A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  mobile: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  tablet: '<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><path d="M11 18h2"/>',
  desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7"/><path d="M12 17v.1"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.4 2"/>',
  building: '<path d="M4 20V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V20"/><path d="M14 10h4.5A1.5 1.5 0 0 1 20 11.5V20"/><path d="M3 20h18"/><path d="M8 8h2M8 12h2M8 16h2"/>',
  menu2: '<path d="M4 6h16M4 12h10M4 18h16"/>',
};
function ico(name, extra) { return '<svg class="ico' + (extra ? ' ' + extra : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICON_PATHS[name] || '') + '</svg>'; }
function ic(name, extra) { const t = document.createElement('template'); t.innerHTML = ico(name, extra); return t.content.firstChild; }
