# -*- coding: utf-8 -*-
"""
Content layer: lets the Foundation edit the site from the admin portal.

The generator stays a plain static-site builder. Before it renders anything it reads one JSON
document (the "published content") and applies it in four ways:

  1. data       Any editable variable in saf/data.py can be replaced wholesale (people, partners,
                news, stories, contact details, bank details, donation amounts, ...).
  2. texts      Any heading, paragraph, list item or caption on any page can be rewritten. Each such
                block is found automatically and identified by a hash of its ORIGINAL wording, so
                an edit survives rebuilds. An edit applies wherever that wording appears, or, if
                saved with "this page only", on that page alone (key "<hash>@<url>").
  3. images     Any photograph slot on any page can be pointed at a different photo from the
                library (key "<slot id>").
  4. seo        Per-page browser title and search description.

Pictures and documents uploaded in the portal live in Supabase Storage; the build downloads them
into the site, so the published site never depends on Supabase at visit time.

With no published document the site builds exactly as before.
"""

import hashlib
import json
import os
import re
import shutil
import subprocess
import urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT_FILE = os.environ.get("SAF_CONTENT") or os.path.join(HERE, "content", "published.json")

# Variables in saf/data.py that are NOT offered for editing (internal wiring, not content).
NOT_EDITABLE = {"STATUSES", "PHOTOS_WITHHELD", "CONTACT_SUBJECTS", "STORY_FORMATS", "FOREIGN_CURRENCIES"}


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------

def load(path=CONTENT_FILE):
    if not os.path.isfile(path):
        return {"data": {}, "texts": {}, "images": {}, "seo": {}, "links": {}}
    with open(path, encoding="utf-8") as fh:
        doc = json.load(fh)
    for k in ("data", "texts", "images", "seo", "links"):
        doc.setdefault(k, {})
    return doc


# ---------------------------------------------------------------------------
# 1. Structured data
# ---------------------------------------------------------------------------

def _tuplify(value, like):
    """JSON has no tuples. Where the original was a list of tuples, give tuples back, so any code
    that relies on that keeps working."""
    if isinstance(like, list) and like and isinstance(like[0], tuple) and isinstance(value, list):
        return [tuple(v) if isinstance(v, list) else v for v in value]
    return value


_URL_KEYS = {"url", "photo", "logo", "thumb", "file", "src", "href", "button_url", "video"}
_SAFE_URL = re.compile(r"^(https?://[^\s\"'<>]+|/[^\s\"'<>]*|[A-Za-z0-9._()\- ]+)$")
_SLUG_KEYS = {"slug", "youtube_id"}
_SAFE_SLUG = re.compile(r"^[A-Za-z0-9_-]+$")


def clean_value(value, key=None):
    """Everything that arrives from the portal is treated as untrusted text: formatting tags are kept to
    a short allow-list, and anything used as a link, a file name or a web address must look like one."""
    if isinstance(value, str):
        v = sanitize(value)
        if key in _URL_KEYS and v and not _SAFE_URL.match(v.strip()):
            return ""
        if key in _SLUG_KEYS and v and not _SAFE_SLUG.match(v.strip()):
            return ""
        return v
    if isinstance(value, list):
        return [clean_value(x, key) for x in value]
    if isinstance(value, dict):
        return {k: clean_value(v, k) for k, v in value.items()}
    return value


LAYOUT_VARS = ("NAV", "FOOTER_UTILITY", "ACCOUNTABILITY_LINKS")


def apply_data(D, overrides, only=None):
    """Replace variables on the data module, in place where possible so that anything that already
    holds a reference (for example SITE, imported by name) sees the change."""
    applied = []
    for name, value in (overrides or {}).items():
        if not name.isupper() or name in NOT_EDITABLE or not hasattr(D, name):
            continue
        if only is not None and name not in only:
            continue
        cur = getattr(D, name)
        value = _tuplify(clean_value(value), cur)
        if name in ("FOOTER_UTILITY", "ACCOUNTABILITY_LINKS") and isinstance(value, list):
            value = [[str(r[0]), r[1] if len(r) > 1 and _SAFE_URL.match(str(r[1]).strip()) else "/"] for r in value if r]
            value = _tuplify(value, cur)
        if isinstance(cur, list) and isinstance(value, list):
            cur[:] = value
        elif isinstance(cur, dict) and isinstance(value, dict):
            cur.clear()
            cur.update(value)
        else:
            setattr(D, name, value)
        applied.append(name)
    if only is None:
        _validate(D)
    return applied


# The field that must be filled in for a record to be published, and whether it needs a web-safe slug.
_REQUIRED = {"CUSTOM_PAGES": "title", "BOARD": "name", "EXECUTIVE": "name", "NEWS": "title", "STORIES": "title", "PARTNERS": "name",
             "EXTERNAL_STORIES": "youtube_id", "PUBLICATIONS": "title", "POLICIES": "title"}
_SLUGGED = {"CUSTOM_PAGES", "BOARD", "EXECUTIVE", "NEWS", "STORIES", "PARTNERS", "POLICIES"}


def _validate(D):
    """A half-finished entry (no name, no title, no video) is left out of the site rather than published
    blank, and every page address is made unique."""
    for name, field in _REQUIRED.items():
        lst = getattr(D, name, None)
        if not isinstance(lst, list):
            continue
        keep, seen = [], set()
        for rec in lst:
            if not isinstance(rec, dict) or not str(rec.get(field, "")).strip():
                continue
            if name in _SLUGGED:
                slug = re.sub(r"[^a-z0-9-]+", "-", str(rec.get("slug") or rec.get(field, "")).lower()).strip("-") or "item"
                base, n = slug, 2
                while slug in seen:
                    slug = "%s-%d" % (base, n)
                    n += 1
                seen.add(slug)
                rec["slug"] = slug
            keep.append(rec)
        lst[:] = keep


def export_seed(D, extra=None):
    """The current content of every editable variable, as plain JSON. The admin portal starts from
    this, and a build with this document applied must produce the same site as a build without."""
    out = {}
    for name in dir(D):
        if not name.isupper() or name.startswith("_") or name in NOT_EDITABLE:
            continue
        out[name] = json.loads(json.dumps(getattr(D, name), default=list))
    for name, value in (extra or {}).items():
        out[name] = json.loads(json.dumps(value, default=list))
    return out


# ---------------------------------------------------------------------------
# 2 and 3. Text blocks and photo slots
# ---------------------------------------------------------------------------

_TAG_RE = re.compile(r"<!--.*?-->|<(/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^>]*?)?)(/?)>", re.S)

_VOID = {"br", "img", "input", "hr", "meta", "link", "source", "wbr", "area", "base", "col", "embed", "param"}
_RAW = {"script", "style"}

# Elements whose whole content the editor treats as one block of text.
_TARGETS = {"h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "summary", "figcaption", "dt", "dd", "th", "td",
            "blockquote"}

# Elements that may sit INSIDE an editable block without making it a container of other blocks.
_INLINE = {"a", "strong", "b", "em", "i", "span", "small", "br", "abbr", "cite", "time", "sup", "sub", "mark",
           "u", "s", "code", "wbr", "svg", "img", "label", "input", "button"}

_SKIP_REGIONS = {"nav", "script", "style", "head", "form", "select", "textarea", "noscript"}

_WS = re.compile(r"\s+")
_TAGS_ONLY = re.compile(r"<[^>]+>")


def _norm(inner):
    return _WS.sub(" ", inner).strip()


def _plain(inner):
    import html as _h
    return _WS.sub(" ", _h.unescape(_TAGS_ONLY.sub(" ", inner))).strip()


def block_key(inner):
    return hashlib.sha1(_norm(inner).encode("utf-8")).hexdigest()[:10]


_ALLOWED_INLINE = re.compile(r"</?(b|strong|i|em|br|a|u|small|sup|sub)\b[^>]*>", re.I)


def sanitize(html_in):
    """Keep only simple formatting and links in text that comes from the portal."""
    def keep(m):
        tag = m.group(0)
        name = re.match(r"</?([a-z]+)", tag, re.I).group(1).lower()
        if tag.startswith("</"):
            return "</%s>" % name
        if name == "br":
            return "<br>"
        if name == "a":
            href = re.search(r'href\s*=\s*"([^"]*)"', tag, re.I) or re.search(r"href\s*=\s*'([^']*)'", tag, re.I)
            url = href.group(1).strip() if href else ""
            if not re.match(r"^(https?:|mailto:|tel:|/|#)", url, re.I):
                return "<a>"
            ext = ' target="_blank" rel="noopener"' if url.lower().startswith("http") else ""
            return '<a href="%s"%s>' % (url.replace('"', "%22"), ext)
        return "<%s>" % name
    # drop every tag that is not on the allow-list, then normalise the ones that are
    out = re.sub(r"<(?!/?(?:b|strong|i|em|br|a|u|small|sup|sub)\b)[^>]*>", "", html_in, flags=re.I)
    out = re.sub(r"<!--.*?-->", "", out, flags=re.S)
    return _ALLOWED_INLINE.sub(keep, out)


def _parse(html):
    """Return element records for editable text blocks and photo figures."""
    pos = 0
    stack = []          # open elements: dicts
    blocks = []
    figures = []
    anchors = []
    skip_depth = 0
    svg_depth = 0
    n = len(html)
    for m in _TAG_RE.finditer(html):
        if m.group(0).startswith("<!--"):
            continue
        closing, name, attrs, selfc = m.group(1), m.group(2).lower(), m.group(3) or "", m.group(4)
        if stack and stack[-1].get("raw") and not (closing and name == stack[-1]["name"]):
            continue                              # inside <script>/<style>: ignore everything
        if not closing:
            if name in _VOID or selfc:
                if name not in _INLINE and stack:
                    for el in stack:
                        el["block_child"] = True
                continue
            el = {"name": name, "start": m.start(), "inner_start": m.end(), "attrs": attrs,
                  "block_child": False, "raw": name in _RAW, "skip": (skip_depth > 0 or name in _SKIP_REGIONS),
                  "in_svg": svg_depth > 0 or name == "svg"}
            if name in _SKIP_REGIONS:
                skip_depth += 1
            if name == "svg":
                svg_depth += 1
            if name not in _INLINE and not el["in_svg"] and stack:
                for open_el in stack:
                    open_el["block_child"] = True
            stack.append(el)
        else:
            # close the nearest matching open element
            idx = None
            for i in range(len(stack) - 1, -1, -1):
                if stack[i]["name"] == name:
                    idx = i
                    break
            if idx is None:
                continue
            el = stack[idx]
            del stack[idx:]
            el["inner_end"] = m.start()
            el["end"] = m.end()
            if el["name"] in _SKIP_REGIONS:
                skip_depth -= 1
            if el["name"] == "svg":
                svg_depth -= 1
            if el["name"] == "figure" and "photo" in el["attrs"] and not el["skip"]:
                figures.append(el)
            if el["name"] == "a" and re.search(r'class="[^"]*\bbtn\b', el["attrs"]) and not el["skip"]:
                anchors.append(el)
            if el["name"] in _TARGETS and not el["skip"] and not el["block_child"]:
                inner = html[el["inner_start"]:el["inner_end"]]
                text = _plain(inner)
                if len(text) >= 2 and re.search(r"[A-Za-z]{2}", text):
                    blocks.append(el)
    return blocks, figures, anchors


_IMG_SRC = re.compile(r'/assets/img/photos/(?P<key>.+?)-(?P<ratio>\d+x\d+)-(?P<focus>[a-z]+)-(?P<w>\d+)\.(?:jpg|webp)')


catalog_links = {}


def process_page(url, html, doc, photos, requested, catalog, used):
    """Annotate photo slots and text blocks and apply the portal's overrides. Returns new html."""
    import html as _h
    texts, images = doc.get("texts", {}), doc.get("images", {})

    # --- A. photo slots (whole <figure> elements are rewritten, from the end backwards) -------------
    _, figures, _a = _parse(html)
    seen, fig_edits = {}, []
    for el in figures:
        seg = html[el["start"]:el["end"]]
        m = _IMG_SRC.search(seg)
        if not m:
            continue
        key, ratio, focus = m.group("key"), m.group("ratio"), m.group("focus")
        idx = seen.get((key, ratio), 0)
        seen[(key, ratio)] = idx + 1
        slot = hashlib.sha1(("%s|%s|%s|%d" % (url, key, ratio, idx)).encode()).hexdigest()[:10]
        used.add("img:" + slot)
        newkey = images.get(slot)
        if newkey and newkey != key and newkey in photos:
            cap = max(int(x) for x in re.findall(r"-(\d+)\.(?:jpg|webp)", seg))
            nf = photos[newkey].get("focus") or focus
            requested.add((newkey, ratio, nf, cap))
            seg = re.sub(r"/assets/img/photos/%s-%s-%s-" % (re.escape(key), ratio, focus),
                         "/assets/img/photos/%s-%s-%s-" % (newkey, ratio, nf), seg)
            if 'alt=""' not in seg:
                seg = re.sub(r'alt="[^"]*"', 'alt="%s"' % _h.escape(photos[newkey].get("alt", ""), quote=True),
                             seg, count=1)
            key = newkey
        open_end = seg.index(">") + 1
        seg = seg[:open_end - 1] + ' data-ei="%s" data-photo="%s">' % (slot, key) + seg[open_end:]
        fig_edits.append((el["start"], el["end"], seg))
    for s0, e0, seg in sorted(fig_edits, key=lambda x: -x[0]):
        html = html[:s0] + seg + html[e0:]

    # --- B0. buttons and button-style links (label and address) -------------------------------------
    links = doc.get("links", {})
    _b, _f, anchors = _parse(html)
    link_edits, link_cat = [], []
    for el in anchors:
        tag = html[el["start"]:el["inner_start"]]
        hm = re.search(r'href="([^"]*)"', tag)
        href = _h.unescape(hm.group(1)) if hm else ""
        inner = html[el["inner_start"]:el["inner_end"]]
        svg_at = inner.find("<svg")
        label_html = inner if svg_at < 0 else inner[:svg_at]
        tail = "" if svg_at < 0 else inner[svg_at:]
        label = _plain(label_html)
        if not label:
            continue
        k = hashlib.sha1((href + "|" + label).encode()).hexdigest()[:10]
        used.add("lnk:" + k)
        ov = links.get(k) or links.get(k + "@" + url)
        new_tag = tag
        new_inner = inner
        if ov:
            used.add("lnk:" + k)
            if ov.get("href") and re.match(r"^(https?:|mailto:|tel:|/|#)", ov["href"].strip(), re.I):
                new_tag = re.sub(r'href="[^"]*"', 'href="%s"' % _h.escape(ov["href"].strip(), quote=True), new_tag, count=1)
            if ov.get("text"):
                new_inner = _h.escape(ov["text"].strip()[:120]) + (" " if tail and not label_html.endswith(" ") else "") + tail
        new_tag = new_tag[:-1] + ' data-el="%s">' % k
        link_edits.append((el["start"], el["inner_end"], new_tag + new_inner))
        link_cat.append({"k": k, "label": label, "href": href})
    for s0, e0, r in sorted(link_edits, key=lambda x: -x[0]):
        html = html[:s0] + r + html[e0:]
    catalog_links[url] = link_cat

    # --- B. text blocks ------------------------------------------------------------------------------
    blocks, _f, _a = _parse(html)
    edits, entries = [], []
    for el in blocks:
        inner = html[el["inner_start"]:el["inner_end"]]
        k = block_key(inner)
        used.add(k)
        new_inner = None
        for cand in (k + "@" + url, k):
            if cand in texts:
                used.add(cand)
                new_inner = sanitize(texts[cand].get("html", "")) if isinstance(texts[cand], dict) else None
                break
        tag = html[el["start"]:el["inner_start"]]
        edits.append((el["start"], el["inner_start"], tag[:-1] + ' data-ek="%s">' % k))
        if new_inner is not None:
            edits.append((el["inner_start"], el["inner_end"], new_inner))
        entries.append({"k": k, "t": el["name"], "o": _plain(inner)[:600], "i": _norm(inner)[:4000],
                        "h": (new_inner if new_inner is not None else _norm(inner))[:4000]})
    for s0, e0, r in sorted(edits, key=lambda x: (-x[0], -x[1])):
        html = html[:s0] + r + html[e0:]
    catalog[url] = entries
    return html


# ---------------------------------------------------------------------------
# 4. Uploaded media (Supabase Storage) -> files in the site
# ---------------------------------------------------------------------------

_STORAGE_URL = re.compile(r"https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/[^\s\"'<>)\\]+")


_SUPABASE_MEDIA = re.compile(r"^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/")


def media_allowed(url):
    """Only files from the Foundation's own storage are ever downloaded into the site."""
    return bool(_SUPABASE_MEDIA.match(str(url or ""))) or bool(os.environ.get("SAF_ALLOW_ANY_URL"))


def fetch_bytes(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "saf-site-build"}), timeout=60) as r:
            return r.read()
    except Exception:
        out = subprocess.run(["curl", "-s", "-f", "-L", url], capture_output=True)
        if out.returncode != 0:
            raise
        return out.stdout


def localise(text, dest_dir, url_prefix="/assets/uploads/", cache=None):
    """Download every Supabase Storage URL in `text` into dest_dir and point the text at the copy."""
    cache = cache if cache is not None else {}

    def sub(m):
        u = m.group(0)
        if u not in cache:
            base = os.path.basename(u.split("?")[0])
            name = hashlib.sha1(u.encode()).hexdigest()[:8] + "-" + re.sub(r"[^A-Za-z0-9._-]", "_", base)
            os.makedirs(dest_dir, exist_ok=True)
            path = os.path.join(dest_dir, name)
            if not os.path.exists(path):
                with open(path, "wb") as fh:
                    fh.write(fetch_bytes(u))
            cache[u] = url_prefix + name
        return cache[u]
    return _STORAGE_URL.sub(sub, text)


# ---------------------------------------------------------------------------
# Video thumbnails
# ---------------------------------------------------------------------------

def ensure_video_thumb(video_id, img_dir):
    """Stories added in the portal need a picture. Fetch YouTube's own thumbnail once and keep it."""
    path = os.path.join(img_dir, video_id + ".jpg")
    if os.path.exists(path):
        return
    try:
        from PIL import Image
        import io
        data = None
        for kind in ("maxresdefault", "hqdefault"):
            try:
                data = fetch_bytes("https://i.ytimg.com/vi/%s/%s.jpg" % (video_id, kind))
                break
            except Exception:
                continue
        if not data:
            return
        im = Image.open(io.BytesIO(data)).convert("RGB")
        im.thumbnail((960, 960))
        os.makedirs(img_dir, exist_ok=True)
        im.save(path, quality=78, optimize=True, progressive=True)
    except Exception as exc:                               # a missing thumbnail must never fail a build
        print("  WARNING: no thumbnail for video %s (%s)" % (video_id, exc))


def ytid(url):
    m = re.search(r"(?:youtu\.be/|youtube\.com/(?:shorts/|watch\?v=|embed/))([A-Za-z0-9_-]{6,})", str(url or ""))
    return m.group(1) if m else ""
