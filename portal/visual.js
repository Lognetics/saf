/* Visual page editor: the real page in a frame. Click any text to edit it; click any photograph to change it. */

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

function renderVisual(main, startUrl) {
  main.className = 'main main--flush';
  main.innerHTML = '';
  const pages = State.site.pages.filter(p => !p.noindex || p.url === '/donate/thank-you/');
  let current = pages.find(p => p.url === startUrl) || pages[0];
  let editing = null, device = 'desktop', frameDoc = null, selectedPhoto = null;

  const list = el('nav', { class: 'vis__pages', 'aria-label': 'Pages' });
  const panel = el('aside', { class: 'vis__panel' });
  const frame = el('iframe', { title: 'Page being edited' });
  const bar = el('div', { class: 'vis__bar' });
  const device$ = el('div', { class: 'seg' }, ['desktop', 'tablet', 'phone'].map(d =>
    el('button', { type: 'button', 'data-d': d, class: d === 'desktop' ? 'is-on' : '', onclick: () => { device = d; $$('button', device$).forEach(b => b.classList.toggle('is-on', b.dataset.d === d)); frame.style.maxWidth = d === 'desktop' ? '100%' : d === 'tablet' ? '820px' : '400px'; frame.style.margin = d === 'desktop' ? '0' : '0 auto'; } }, d[0].toUpperCase() + d.slice(1))));
  main.append(el('div', { class: 'vis' }, list, el('div', { class: 'vis__frame' }, bar, frame), panel));

  const search = el('input', { type: 'text', placeholder: 'Find a page…', style: 'margin:.5rem 1rem;width:calc(100% - 2rem)' });
  search.addEventListener('input', drawList);
  function drawList() {
    list.innerHTML = ''; list.append(search);
    const q = search.value.toLowerCase();
    const groups = {};
    pages.filter(p => !q || p.title.toLowerCase().includes(q) || p.url.includes(q)).forEach(p => (groups[p.kind] = groups[p.kind] || []).push(p));
    Object.entries(groups).forEach(([k, ps]) => {
      list.append(el('h3', {}, k));
      ps.forEach(p => list.append(el('a', { href: '#/pages' + p.url, class: p.url === current.url ? 'is-active' : '', onclick: e => { e.preventDefault(); go(p); } }, p.title)));
    });
  }

  function go(p) {
    commitEdit();
    current = p; selectedPhoto = null;
    history.replaceState(null, '', '#/pages' + p.url);
    drawList(); drawBar(); drawPanel();
    frame.src = p.url + '?_edit=1';
  }

  function drawBar() {
    bar.innerHTML = '';
    bar.append(el('strong', {}, current.title), el('span', { class: 'muted small' }, current.url), el('span', { class: 'spacer' }), device$,
      el('a', { class: 'btn btn--sm', href: current.url, target: '_blank', rel: 'noopener' }, 'Open live page'));
  }

  /* ---------- editing ---------- */
  function applyDraft() {
    if (!frameDoc) return;
    $$('[data-ek]', frameDoc).forEach(n => {
      const ov = textOverride(current.url, n.dataset.ek);
      if (ov && n !== editing) n.innerHTML = ov.html;
    });
    $$('[data-ei]', frameDoc).forEach(fig => {
      const key = State.draft.images[fig.dataset.ei];
      if (key) swapFigure(fig, key);
    });
  }

  function swapFigure(fig, key) {
    if (!fig.__orig) fig.__orig = fig.innerHTML;
    const src = photoThumb(key); if (!src) return;
    const alt = (library()[key] || {}).alt || '';
    const cap = fig.querySelector('figcaption');
    fig.querySelectorAll('picture,img').forEach(x => x.remove());
    const img = frameDoc.createElement('img'); img.src = src; img.alt = alt; img.style.cssText = 'width:100%;height:100%;object-fit:cover;aspect-ratio:var(--photo-ratio,16/9);border-radius:inherit;display:block';
    fig.prepend(img);
    if (cap) fig.append(cap);
  }

  function startEdit(node) {
    if (editing === node) return;
    commitEdit();
    editing = node;
    node.__start = node.innerHTML;
    node.contentEditable = 'true';
    node.classList.add('ed-on');
    node.focus();
    drawPanel();
  }

  function commitEdit() {
    const node = editing; if (!node) return;
    editing = null;
    node.contentEditable = 'false'; node.classList.remove('ed-on');
    const key = node.dataset.ek;
    const html = sanitizeHtml(node.innerHTML);
    if (norm(html) !== norm(sanitizeHtml(node.__start))) {
      const entry = (State.catalog[current.url] || []).find(b => b.k === key);
      const orig = entry ? entry.i : '';
      const forced = node.closest('footer,header,.topbar,.cookie');
      const scope = forced ? 'all' : (pagesWithText(key).length > 1 ? (State.scopeChoice || 'page') : 'all');
      setTextOverride(current.url, key, html, scope, orig);
      $$('[data-ek="' + key + '"]', frameDoc).forEach(n => { if (n !== node) n.innerHTML = html; });
      node.innerHTML = html;
    }
    drawPanel();
  }

  function onFrameLoad() {
    frameDoc = frame.contentDocument;
    if (!frameDoc || !frameDoc.body) return;
    const st = frameDoc.createElement('style');
    st.textContent = '[data-ek]{cursor:text}[data-ek]:hover{outline:2px dashed #F18A1B;outline-offset:3px}[data-ek].ed-on{outline:2px solid #026DB3;outline-offset:3px;background:rgba(2,109,179,.06)}[data-ei]{cursor:pointer}[data-ei]:hover{outline:4px solid #F18A1B;outline-offset:-4px}[data-reveal],[data-reveal]>*{opacity:1!important;transform:none!important;animation:none!important}.cookie{display:none!important}html{scroll-behavior:auto!important}';
    frameDoc.head.append(st);
    frameDoc.addEventListener('click', e => {
      const t = e.target;
      const ek = t.closest && t.closest('[data-ek]');
      const under = frameDoc.elementsFromPoint ? frameDoc.elementsFromPoint(e.clientX, e.clientY) : [];
      const ei = (t.closest && t.closest('[data-ei]')) || under.map(x => x.closest && x.closest('[data-ei]')).find(Boolean);
      const link = t.closest && t.closest('a,button,summary,label,[data-yt],[data-yt-inline]');
      if (ek && (editing === ek || !ei)) { e.preventDefault(); e.stopPropagation(); if (editing !== ek) startEdit(ek); return; }
      if (ei) { e.preventDefault(); e.stopPropagation(); selectedPhoto = ei; commitEdit(); drawPanel(); return; }
      if (link) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    frameDoc.addEventListener('submit', e => e.preventDefault(), true);
    frameDoc.addEventListener('keydown', e => {
      if (!editing) return;
      if (e.key === 'Escape') { editing.innerHTML = editing.__start; const n = editing; editing = null; n.contentEditable = 'false'; n.classList.remove('ed-on'); drawPanel(); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (/^h[1-6]$/i.test(editing.nodeName)) { commitEdit(); return; }
        frameDoc.execCommand('insertLineBreak');
      }
    }, true);
    frameDoc.addEventListener('paste', e => {
      if (!editing) return; e.preventDefault();
      frameDoc.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
    }, true);
    frameDoc.addEventListener('focusout', e => { if (editing && e.target === editing) setTimeout(() => { if (frameDoc.activeElement !== editing) commitEdit(); }, 0); });
    applyDraft();
    drawPanel();
  }
  frame.addEventListener('load', onFrameLoad);

  /* ---------- side panel ---------- */
  function drawPanel() {
    panel.innerHTML = '';
    panel.append(el('h3', {}, 'How to edit'), el('p', { class: 'small muted' }, 'Click any text on the page to change it. Click a photograph to swap it. Changes are saved as a draft; press Publish when you are ready.'));

    if (editing) {
      const key = editing.dataset.ek;
      const n = pagesWithText(key).length;
      const forced = editing.closest('footer,header,.topbar,.cookie');
      panel.append(el('hr'), el('h3', {}, 'Editing text'),
        el('div', { class: 'tbar' },
          tbtn('B', 'Bold', () => frameDoc.execCommand('bold')), tbtn('I', 'Italic', () => frameDoc.execCommand('italic')),
          tbtn('Link', 'Add a link', async () => { const sel = frameDoc.getSelection().toString(); if (!sel) { toast('Select some words first.', true); return; } const u = await promptDialog('Add a link', 'Web address (https://…), email (mailto:…) or page (/contact/)', 'https://'); if (u) { frameDoc.execCommand('createLink', false, u); } }),
          tbtn('Unlink', 'Remove link', () => frameDoc.execCommand('unlink')), tbtn('Clear', 'Remove formatting', () => frameDoc.execCommand('removeFormat'))),
        n > 1 && !forced ? el('div', { class: 'field' }, el('span', { class: 'lab' }, 'This wording appears on ' + n + ' pages. Apply the change to:'),
          el('div', { class: 'seg' }, [['page', 'This page only'], ['all', 'All of them']].map(([v, l]) => el('button', { type: 'button', class: (State.scopeChoice || 'page') === v ? 'is-on' : '', onclick: ev => { State.scopeChoice = v; $$('button', ev.target.parentNode).forEach(b => b.classList.toggle('is-on', b === ev.target)); } }, l)))) : null,
        forced ? el('p', { class: 'small muted' }, 'This text appears on every page, so the change applies everywhere.') : null,
        el('p', { class: 'small muted' }, 'Press Enter for a line break, Esc to cancel. Click outside the text when you are done.'));
    }

    const hasText = editing ? [editing.dataset.ek] : [];
    const ovs = Object.keys(State.draft.texts).filter(k => k.endsWith('@' + current.url) || (State.catalog[current.url] || []).some(b => b.k === k));
    if (!editing && ovs.length) {
      panel.append(el('hr'), el('h3', {}, 'Changed on this page (' + ovs.length + ')'));
      ovs.slice(0, 12).forEach(k => {
        const key = k.split('@')[0];
        const e = (State.catalog[current.url] || []).find(b => b.k === key);
        panel.append(el('div', { class: 'small', style: 'margin-bottom:.5rem' }, el('span', { class: 'muted' }, '“' + ((e && e.o) || key).slice(0, 70) + '”'), ' ',
          el('button', { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => { clearTextOverride(current.url, key); if (e) $$('[data-ek="' + key + '"]', frameDoc).forEach(n => n.innerHTML = e.i); drawPanel(); toast('Restored the original wording'); } }, 'Undo')));
      });
    }

    if (selectedPhoto && !editing) {
      const slot = selectedPhoto.dataset.ei, orig = selectedPhoto.dataset.photo;
      const now = State.draft.images[slot] || orig;
      panel.append(el('hr'), el('h3', {}, 'Photograph'),
        el('div', { class: 'imgfield' }, el('img', { src: photoThumb(now), alt: '' }), el('div', {},
          el('p', { class: 'small muted', style: 'margin:0 0 .4rem' }, (library()[now] || {}).alt || now))),
        el('div', { class: 'row', style: 'margin-top:.5rem' },
          el('button', { class: 'btn btn--primary btn--sm', type: 'button', onclick: async () => {
            const k = await pickPhoto(now); if (!k) return;
            setImageOverride(slot, k, orig); swapFigure(selectedPhoto, k); drawPanel(); toast('Photograph changed. It will appear on the live site after you publish.');
          } }, 'Choose another photograph'),
          State.draft.images[slot] ? el('button', { class: 'btn btn--sm', type: 'button', onclick: () => { setImageOverride(slot, null, orig); if (selectedPhoto.__orig) selectedPhoto.innerHTML = selectedPhoto.__orig; drawPanel(); } }, 'Restore original') : null),
        el('p', { class: 'small muted' }, 'Photographs are cropped to fit. To change a description or the focus of a photograph, use Photo library.'));
    }

    const seo = seoFor(current.url);
    const t = el('input', { type: 'text', value: seo.title || '' });
    const d = el('textarea', { style: 'min-height:70px' }, seo.description || '');
    const count = el('span', { class: 'small muted' }, (seo.description || '').length + ' / 155');
    const upd = () => { setSeo(current.url, t.value.trim(), d.value.trim()); count.textContent = d.value.length + ' / 155'; };
    t.addEventListener('input', upd); d.addEventListener('input', upd);
    panel.append(el('hr'), el('h3', {}, 'Search engine listing'),
      el('p', { class: 'small muted' }, 'How this page appears on Google. Keep the description under about 155 characters.'),
      field('Page title', t), field('Description', d), count);
  }
  const tbtn = (label, title, fn) => el('button', { type: 'button', title, onmousedown: e => e.preventDefault(), onclick: fn }, label);

  drawList(); drawBar(); drawPanel();
  frame.src = current.url + '?_edit=1';
  return () => commitEdit();
}
