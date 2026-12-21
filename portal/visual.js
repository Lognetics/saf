/* Visual page editor: the real page in a frame. Click any text to edit it; click a photograph or a button to change it. */

function sanitizeHtml(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const walk = node => {
    let out = '';
    node.childNodes.forEach(c => {
      if (c.nodeType === 3) { out += c.nodeValue.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); return; }
      if (c.nodeType !== 1) return;
      const n = c.nodeName.toLowerCase();
      const inner = walk(c);
      if (n === 'b' || n === 'strong') out += '<strong>' + inner + '</strong>';
      else if (n === 'i' || n === 'em') out += '<em>' + inner + '</em>';
      else if (n === 'u') out += '<u>' + inner + '</u>';
      else if (n === 'br') out += '<br>';
      else if (n === 'a') {
        const h = (c.getAttribute('href') || '').trim();
        out += /^(https?:|mailto:|tel:|\/|#)/i.test(h) ? '<a href="' + h.replace(/"/g, '%22') + '">' + inner + '</a>' : inner;
      } else if (n === 'div' || n === 'p') out += inner + '<br>';
      else out += inner;
    });
    return out;
  };
  return walk(t.content).replace(/(<br>)+$/, '').replace(/&amp;amp;/g, '&amp;');
}

const put = (node, ...kids) => node.append(...kids.flat().filter(x => x != null && x !== false));

function renderVisual(main, startUrl) {
  setTitle('Edit pages');
  main.className = 'main main--flush';
  main.innerHTML = '';
  const pages = State.site.pages.filter(p => !p.noindex || ['/donate/thank-you/', '/404.html'].includes(p.url));
  let current = pages.find(p => p.url === startUrl) || pages[0];
  let editing = null, frameDoc = null, selPhoto = null, selLink = null, tab = 'edit', highlight = false, pendingJump = null;

  const frame = el('iframe', { title: 'Page being edited' });
  const stage = el('div', { class: 'vis__stage' }, frame);
  const bar = el('div', { class: 'vis__bar' });
  const panel = el('aside', { class: 'vis__panel' });
  main.append(el('div', { class: 'vis' }, el('div', { class: 'vis__frame' }, bar, stage), panel));

  /* ---------- toolbar ---------- */
  const device$ = el('div', { class: 'seg' }, [['desktop', 'desktop', '100%'], ['tablet', 'tablet', '820px'], ['phone', 'mobile', '400px']].map(([d, i, w]) =>
    el('button', { type: 'button', title: d[0].toUpperCase() + d.slice(1), 'data-d': d, class: d === 'desktop' ? 'is-on' : '', onclick: () => { $$('button', device$).forEach(b => b.classList.toggle('is-on', b.dataset.d === d)); frame.style.maxWidth = w; } }, ic(i))));
  const hl$ = el('button', { class: 'btn btn--sm', type: 'button', title: 'Outline everything you can edit', onclick: () => { highlight = !highlight; hl$.classList.toggle('btn--blue', highlight); applyHighlight(); } }, ic('eye'), 'Show editable areas');
  const picker = el('div', { class: 'pagepick' });
  const pickBtn = el('button', { class: 'btn', type: 'button', onclick: () => toggleMenu() });
  const menu = el('div', { class: 'pagepick__menu', hidden: true });
  picker.append(pickBtn, menu);
  const find$ = el('input', { type: 'text', placeholder: 'Find any text on the site…', style: 'width:200px;min-height:38px' });
  const findMenu = el('div', { class: 'pagepick__menu', hidden: true, style: 'left:auto;width:min(460px,90vw)' });
  const findWrap = el('div', { class: 'pagepick' }, find$, findMenu);
  bar.append(picker, findWrap, el('span', { class: 'spacer' }), hl$, device$,
    el('a', { class: 'btn btn--sm', id: 'open-live', target: '_blank', rel: 'noopener', title: 'Open the live page in a new tab' }, ic('external')));

  function drawBar() {
    pickBtn.innerHTML = ''; pickBtn.append(ic('layout'), el('span', {}, current.title), ic('down'));
    $('#open-live', bar).href = current.url;
  }
  function toggleMenu(force) {
    const open = force != null ? force : menu.hidden;
    menu.hidden = !open;
    if (open) drawMenu('');
  }
  function drawMenu(q) {
    menu.innerHTML = '';
    const s = el('input', { type: 'text', placeholder: 'Search pages…', value: q, style: 'margin-bottom:.4rem' });
    s.addEventListener('input', () => drawMenu(s.value.toLowerCase()));
    menu.append(s);
    const groups = {};
    pages.filter(p => !q || p.title.toLowerCase().includes(q) || p.url.includes(q)).forEach(p => (groups[p.kind] = groups[p.kind] || []).push(p));
    Object.entries(groups).forEach(([k, ps]) => { menu.append(el('h3', {}, k)); ps.forEach(p => menu.append(el('a', { href: '#/pages' + p.url, class: p.url === current.url ? 'is-active' : '', onclick: e => { e.preventDefault(); toggleMenu(false); go(p); } }, p.title, el('small', {}, p.url)))); });
    s.focus();
  }
  document.addEventListener('click', docClick);
  function docClick(e) { if (!picker.contains(e.target)) menu.hidden = true; if (!findWrap.contains(e.target)) findMenu.hidden = true; }

  /* find text across every page */
  find$.addEventListener('input', () => {
    const q = find$.value.trim().toLowerCase(); findMenu.innerHTML = '';
    if (q.length < 3) { findMenu.hidden = true; return; }
    let n = 0; const seen = new Set();
    for (const [url, blocks] of Object.entries(State.catalog)) for (const b of blocks) {
      if (n >= 30) break;
      if (!b.o.toLowerCase().includes(q) || seen.has(b.k + url)) continue; seen.add(b.k + url);
      const pg = pages.find(p => p.url === url); if (!pg) continue; n++;
      const at = b.o.toLowerCase().indexOf(q);
      findMenu.append(el('a', { href: '#', onclick: e => { e.preventDefault(); findMenu.hidden = true; pendingJump = b.k; if (pg.url === current.url) jump(); else go(pg); } },
        '…' + b.o.slice(Math.max(0, at - 30), at + 70) + '…', el('small', {}, pg.title)));
    }
    if (!n) findMenu.append(el('p', { class: 'muted small', style: 'padding:.6rem' }, 'No text found.'));
    findMenu.hidden = false;
  });
  function jump() {
    if (!pendingJump || !frameDoc) return;
    const n = frameDoc.querySelector('[data-ek="' + pendingJump + '"]'); pendingJump = null;
    if (n) { n.scrollIntoView({ block: 'center' }); n.style.transition = 'background .3s'; n.style.background = '#FFE9A8'; setTimeout(() => { n.style.background = ''; }, 1800); }
  }

  function go(p) {
    commitEdit(); current = p; selPhoto = selLink = null; editing = null; tab = 'edit';
    history.replaceState(null, '', '#/pages' + p.url);
    drawBar(); drawPanel(); frame.src = p.url + '?_edit=1';
  }

  /* ---------- draft overlay ---------- */
  function applyDraft() {
    if (!frameDoc) return;
    $$('[data-ek]', frameDoc).forEach(n => { const ov = textOverride(current.url, n.dataset.ek); if (ov && n !== editing) n.innerHTML = ov.html; });
    $$('[data-ei]', frameDoc).forEach(fig => { const key = State.draft.images[fig.dataset.ei]; if (key) swapFigure(fig, key); });
    $$('[data-el]', frameDoc).forEach(a => { const ov = linkOverride(current.url, a.dataset.el); if (ov) applyLinkDom(a, ov); });
  }
  function applyLinkDom(a, ov) {
    if (ov.href) a.setAttribute('href', ov.href);
    if (ov.text) { const nodes = [...a.childNodes].filter(x => x.nodeType === 3); if (nodes.length) { nodes[0].nodeValue = ov.text + ' '; nodes.slice(1).forEach(x => x.remove()); } else a.prepend(ov.text + ' '); }
  }
  function swapFigure(fig, key) {
    if (!fig.__orig) fig.__orig = fig.innerHTML;
    const src = photoThumb(key); if (!src) return;
    const alt = (library()[key] || {}).alt || '';
    const cap = fig.querySelector('figcaption');
    fig.querySelectorAll('picture,img').forEach(x => x.remove());
    const img = frameDoc.createElement('img'); img.src = src; img.alt = alt; img.style.cssText = 'width:100%;height:100%;object-fit:cover;aspect-ratio:var(--photo-ratio,16/9);border-radius:inherit;display:block';
    fig.prepend(img); if (cap) fig.append(cap);
  }
  function applyHighlight() {
    if (!frameDoc || !frameDoc.body) return;
    frameDoc.body.classList.toggle('ed-hl', highlight);
  }

  /* ---------- text editing ---------- */
  function startEdit(node) {
    if (editing === node) return;
    commitEdit(); selPhoto = selLink = null;
    editing = node; node.__start = node.innerHTML;
    node.contentEditable = 'true'; node.classList.add('ed-on'); node.focus();
    tab = 'edit'; drawPanel();
  }
  function commitEdit() {
    const node = editing; if (!node) return;
    editing = null; node.contentEditable = 'false'; node.classList.remove('ed-on');
    const key = node.dataset.ek, html = sanitizeHtml(node.innerHTML);
    if (norm(html) !== norm(sanitizeHtml(node.__start))) {
      const entry = (State.catalog[current.url] || []).find(b => b.k === key);
      const forced = node.closest('footer,header,.topbar,.cookie');
      const scope = forced ? 'all' : (pagesWithText(key).length > 1 ? (State.scopeChoice || 'page') : 'all');
      setTextOverride(current.url, key, html, scope, entry ? entry.i : '');
      $$('[data-ek="' + key + '"]', frameDoc).forEach(n => { if (n !== node) n.innerHTML = html; });
      node.innerHTML = html;
    }
    drawPanel();
  }

  function onFrameLoad() {
    frameDoc = frame.contentDocument;
    if (!frameDoc || !frameDoc.body) return;
    const st = frameDoc.createElement('style');
    st.textContent = '[data-ek]{cursor:text}[data-ek]:hover{outline:2px dashed #F18A1B;outline-offset:3px}[data-ek].ed-on{outline:2px solid #026DB3;outline-offset:3px;background:rgba(2,109,179,.06)}[data-ei]{cursor:pointer}[data-ei]:hover{outline:4px solid #F18A1B;outline-offset:-4px}[data-el]{cursor:pointer}[data-el]:hover{outline:3px dashed #F18A1B;outline-offset:3px}.ed-hl [data-ek]{outline:1px dashed rgba(2,109,179,.55);outline-offset:2px}.ed-hl [data-ei]{outline:3px solid rgba(241,138,27,.6);outline-offset:-3px}.ed-hl [data-el]{outline:2px dashed rgba(31,143,118,.8);outline-offset:2px}[data-reveal],[data-reveal]>*{opacity:1!important;transform:none!important;animation:none!important}.cookie{display:none!important}html{scroll-behavior:auto!important}';
    frameDoc.head.append(st);
    frameDoc.addEventListener('click', e => {
      const t = e.target;
      const ek = t.closest && t.closest('[data-ek]');
      const el_ = t.closest && t.closest('[data-el]');
      const under = frameDoc.elementsFromPoint ? frameDoc.elementsFromPoint(e.clientX, e.clientY) : [];
      const ei = (t.closest && t.closest('[data-ei]')) || under.map(x => x.closest && x.closest('[data-ei]')).find(Boolean);
      const link = t.closest && t.closest('a,button,summary,label,[data-yt],[data-yt-inline]');
      if (el_) { e.preventDefault(); e.stopPropagation(); commitEdit(); selLink = el_; selPhoto = null; tab = 'edit'; drawPanel(); return; }
      if (ek && (editing === ek || !ei)) { e.preventDefault(); e.stopPropagation(); if (editing !== ek) startEdit(ek); return; }
      if (ei) { e.preventDefault(); e.stopPropagation(); commitEdit(); selPhoto = ei; selLink = null; tab = 'edit'; drawPanel(); return; }
      if (link) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    frameDoc.addEventListener('submit', e => e.preventDefault(), true);
    frameDoc.addEventListener('keydown', e => {
      if (!editing) return;
      if (e.key === 'Escape') { editing.innerHTML = editing.__start; const n = editing; editing = null; n.contentEditable = 'false'; n.classList.remove('ed-on'); drawPanel(); return; }
      if (e.key === 'Enter') { e.preventDefault(); if (/^h[1-6]$/i.test(editing.nodeName)) { commitEdit(); return; } frameDoc.execCommand('insertLineBreak'); }
    }, true);
    frameDoc.addEventListener('paste', e => { if (!editing) return; e.preventDefault(); frameDoc.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); }, true);
    frameDoc.addEventListener('focusout', e => { if (editing && e.target === editing) setTimeout(() => { if (frameDoc.activeElement !== editing) commitEdit(); }, 0); });
    applyDraft(); applyHighlight(); drawPanel(); jump();
  }
  frame.addEventListener('load', onFrameLoad);

  /* ---------- side panel ---------- */
  const tbtn = (label, title, fn) => el('button', { type: 'button', title, onmousedown: e => e.preventDefault(), onclick: fn }, label);

  function drawPanel() {
    panel.innerHTML = '';
    const changes = changesHere();
    panel.append(el('div', { class: 'tabs' }, [['edit', 'Edit'], ['page', 'Page'], ['changes', 'Changes' + (changes.length ? ' (' + changes.length + ')' : '')]].map(([id, l]) =>
      el('button', { type: 'button', class: id === tab ? 'is-on' : '', onclick: () => { tab = id; drawPanel(); } }, l))));
    const pane = el('div', { class: 'vis__pane' }); panel.append(pane);
    if (tab === 'page') return paneSeo(pane);
    if (tab === 'changes') return paneChanges(pane, changes);
    if (editing) return paneText(pane);
    if (selPhoto) return panePhoto(pane);
    if (selLink) return paneLink(pane);
    paneCoach(pane);
  }

  function paneCoach(pane) {
    put(pane, el('div', { class: 'coach' }, el('h3', {}, 'Click to edit'),
      el('p', {}, 'Click any text on the page and type. Click a photograph to swap it. Click a button to change its label or where it goes.'),
      el('p', { style: 'margin:0' }, 'Your changes save automatically as a draft. Press ', el('b', {}, 'Publish'), ' when you are ready.')),
      el('p', { class: 'small muted' }, 'Tip: use "Show editable areas" in the toolbar to see everything you can change on this page, and the search box to find any wording on the whole site.'));
  }

  function paneText(pane) {
    const key = editing.dataset.ek, n = pagesWithText(key).length, forced = editing.closest('footer,header,.topbar,.cookie');
    put(pane, el('h3', {}, 'Editing text'),
      el('div', { class: 'tbar' },
        tbtn('B', 'Bold', () => frameDoc.execCommand('bold')), tbtn(el('i', {}, 'I'), 'Italic', () => frameDoc.execCommand('italic')),
        tbtn(ic('link'), 'Add a link', async () => { const sel = frameDoc.getSelection().toString(); if (!sel) { toast('Select some words first.', true); return; } const u = await promptDialog('Add a link', 'Web address (https://…), email (mailto:…) or page (/contact/)', 'https://'); if (u) frameDoc.execCommand('createLink', false, u); }),
        tbtn('Unlink', 'Remove link', () => frameDoc.execCommand('unlink')), tbtn('Clear', 'Remove formatting', () => frameDoc.execCommand('removeFormat'))),
      n > 1 && !forced ? scopeChooser('This wording appears on ' + n + ' pages. Apply the change to:') : null,
      forced ? el('p', { class: 'small muted' }, 'This text appears on every page, so the change applies everywhere.') : null,
      el('p', { class: 'small muted' }, el('span', { class: 'kbd' }, 'Enter'), ' line break · ', el('span', { class: 'kbd' }, 'Esc'), ' cancel · click outside when done.'));
  }
  function scopeChooser(label) {
    return el('div', { class: 'field' }, el('span', { class: 'lab' }, label),
      el('div', { class: 'seg' }, [['page', 'This page only'], ['all', 'All of them']].map(([v, l]) => el('button', { type: 'button', class: (State.scopeChoice || 'page') === v ? 'is-on' : '', onclick: ev => { State.scopeChoice = v; $$('button', ev.currentTarget.parentNode).forEach(b => b.classList.toggle('is-on', b === ev.currentTarget)); } }, l))));
  }

  function panePhoto(pane) {
    const slot = selPhoto.dataset.ei, orig = selPhoto.dataset.photo, now = State.draft.images[slot] || orig;
    put(pane, el('h3', {}, 'Photograph'),
      el('div', { class: 'drop' }, el('img', { src: photoThumb(now), alt: '' }), el('p', { style: 'margin:0' }, (library()[now] || {}).alt || now)),
      el('div', { class: 'row', style: 'margin-top:.8rem' },
        el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: async () => { const k = await pickPhoto(now); if (!k) return; setImageOverride(slot, k, orig); swapFigure(selPhoto, k); drawPanel(); toast('Photograph changed. It goes live when you publish.'); } }, ic('image'), 'Choose another photograph'),
        State.draft.images[slot] ? el('button', { class: 'btn btn--sm', type: 'button', onclick: () => { setImageOverride(slot, null, orig); if (selPhoto.__orig) selPhoto.innerHTML = selPhoto.__orig; drawPanel(); } }, ic('undo'), 'Restore original') : null),
      el('p', { class: 'small muted', style: 'margin-top:.8rem' }, 'Photographs are cropped to fit. To change a description or what is kept when cropping, use the Photo library.'));
  }

  function paneLink(pane) {
    const key = selLink.dataset.el;
    const entry = (State.linkCatalog[current.url] || []).find(b => b.k === key) || { label: selLink.textContent.trim(), href: selLink.getAttribute('href') };
    const ov = linkOverride(current.url, key) || {};
    const text = el('input', { type: 'text', value: ov.text || entry.label });
    const href = el('input', { type: 'text', value: ov.href || entry.href, list: pagesDatalist() });
    const apply = () => {
      const scope = (selLink.closest('header,footer') || pagesWithLink(key).length <= 1) ? 'all' : (State.scopeChoice || 'page');
      setLinkOverride(current.url, key, text.value.trim(), href.value.trim(), scope, entry);
      $$('[data-el="' + key + '"]', frameDoc).forEach(a => applyLinkDom(a, { text: text.value.trim(), href: href.value.trim() }));
      drawChangesBadge();
    };
    text.addEventListener('input', apply); href.addEventListener('input', apply);
    const n = pagesWithLink(key).length;
    put(pane, el('h3', {}, 'Button'), field('Label', text), field('Goes to', href, 'A page on this site (for example /donate/) or a full web address.'),
      n > 1 && !selLink.closest('header,footer') ? scopeChooser('This button appears on ' + n + ' pages. Apply the change to:') : null,
      selLink.closest('header,footer') ? el('p', { class: 'small muted' }, 'This button appears on every page, so the change applies everywhere.') : null,
      linkOverride(current.url, key) ? el('button', { class: 'btn btn--sm', type: 'button', onclick: () => { clearLinkOverride(current.url, key); applyLinkDom(selLink, { text: entry.label, href: entry.href }); selLink = null; drawPanel(); } }, ic('undo'), 'Restore original') : null);
  }
  function drawChangesBadge() { const t = $$('.tabs button', panel)[2]; if (t) { const c = changesHere().length; t.textContent = 'Changes' + (c ? ' (' + c + ')' : ''); } }

  function paneSeo(pane) {
    const seo = seoFor(current.url);
    const t = el('input', { type: 'text', value: seo.title || '' });
    const d = el('textarea', { style: 'min-height:90px' }, seo.description || '');
    const count = el('span', { class: 'small muted' }, (seo.description || '').length + ' / 155 characters');
    const upd = () => { setSeo(current.url, t.value.trim(), d.value.trim()); count.textContent = d.value.length + ' / 155 characters'; count.style.color = d.value.length > 160 ? 'var(--red)' : ''; };
    t.addEventListener('input', upd); d.addEventListener('input', upd);
    put(pane, el('h3', {}, 'Search engine listing'), el('p', { class: 'small muted' }, 'How this page appears on Google and when shared. Keep the description under about 155 characters.'),
      field('Page title', t), field('Description', d), count);
  }

  function changesHere() {
    const out = []; const cat = State.catalog[current.url] || [];
    Object.keys(State.draft.texts).forEach(k => { const key = k.split('@')[0]; if (k.endsWith('@' + current.url) || (!k.includes('@') && cat.some(b => b.k === key))) out.push({ type: 'text', k, key }); });
    Object.keys(State.draft.links).forEach(k => { const key = k.split('@')[0]; if (k.endsWith('@' + current.url) || (!k.includes('@') && (State.linkCatalog[current.url] || []).some(b => b.k === key))) out.push({ type: 'link', k, key }); });
    if (frameDoc) $$('[data-ei]', frameDoc).forEach(f => { if (State.draft.images[f.dataset.ei]) out.push({ type: 'image', k: f.dataset.ei }); });
    if (State.draft.seo[current.url]) out.push({ type: 'seo', k: current.url });
    return out;
  }
  function paneChanges(pane, changes) {
    put(pane, el('h3', {}, 'Changes on this page'));
    if (!changes.length) { put(pane, el('div', { class: 'empty' }, ic('check'), 'No changes yet.')); return; }
    changes.forEach(c => {
      let label = '';
      if (c.type === 'text') { const e = (State.catalog[current.url] || []).find(b => b.k === c.key); label = 'Text: “' + ((e && e.o) || c.key).slice(0, 60) + '”'; }
      if (c.type === 'link') { const e = (State.linkCatalog[current.url] || []).find(b => b.k === c.key); label = 'Button: ' + ((e && e.label) || c.key); }
      if (c.type === 'image') label = 'A photograph was changed';
      if (c.type === 'seo') label = 'Search engine listing';
      put(pane, el('div', { class: 'tl' }, el('div', { class: 'tl__dot' }, ic(c.type === 'image' ? 'image' : c.type === 'link' ? 'link' : c.type === 'seo' ? 'search' : 'edit')), el('div', { style: 'min-width:0' }, el('b', { style: 'font-size:.88rem;font-weight:650' }, label)), el('span', { class: 'spacer' }),
        el('button', { class: 'btn btn--sm', type: 'button', onclick: () => {
          if (c.type === 'text') { clearTextOverride(current.url, c.key); const e = (State.catalog[current.url] || []).find(b => b.k === c.key); if (e && frameDoc) $$('[data-ek="' + c.key + '"]', frameDoc).forEach(n => n.innerHTML = e.i); }
          if (c.type === 'link') { clearLinkOverride(current.url, c.key); frame.src = current.url + '?_edit=1'; }
          if (c.type === 'image') { setImageOverride(c.k, null, ''); frame.src = current.url + '?_edit=1'; }
          if (c.type === 'seo') { delete State.draft.seo[current.url]; touch(); }
          drawPanel();
        } }, 'Undo')));
    });
  }

  drawBar(); drawPanel();
  frame.src = current.url + '?_edit=1';
  return () => { commitEdit(); document.removeEventListener('click', docClick); };
}
