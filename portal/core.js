/* Core: state, the draft document, saving, publishing and uploads. */

const Cfg = window.PORTAL_CONFIG || {};
let sb = null;

const emptyDoc = () => ({ data: {}, texts: {}, images: {}, seo: {} });
const State = {
  user: null, role: null, seed: {}, site: { pages: [], photos: {}, seo: {}, orphans: {}, usedVars: [] }, catalog: {},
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
  for (const part of ['data', 'texts', 'images', 'seo']) {
    const keys = new Set([...Object.keys(a[part] || {}), ...Object.keys(b[part] || {})]);
    for (const k of keys) if (!same((a[part] || {})[k], (b[part] || {})[k])) n++;
  }
  return n;
}
const unpublishedCount = () => diffCount(State.draft, State.published);

function updateStatus() {
  const s = $('#status');
  if (!s) return;
  const n = unpublishedCount();
  const saved = State.saving ? 'Saving…' : State.dirty ? 'Unsaved changes' : (State.lastSaved ? 'Draft saved' : '');
  s.innerHTML = '';
  s.append(el('span', {}, saved), ' · ', el('b', {}, n ? `${n} change${n === 1 ? '' : 's'} not yet published` : 'Everything is published'));
  const pub = $('#btn-publish');
  if (pub) pub.disabled = n === 0 && !State.dirty;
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
  const [seed, site, catalog] = await Promise.all([fetchJson('/admin/seed.json'), fetchJson('/admin/site.json'), fetchJson('/admin/catalog.json')]);
  State.seed = seed; State.site = site; State.catalog = catalog;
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
