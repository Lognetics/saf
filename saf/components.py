# -*- coding: utf-8 -*-
"""Higher-level building blocks assembled from the layout primitives."""

from . import data as D
from .layout import (icon, esc, chip, btn, breadcrumbs, section_head, note,
                     newsletter_form, image_placeholder)

PILLAR_BY_SLUG = {p["slug"]: p for p in D.PILLARS}
PROGRAMME_BY_SLUG = {p["slug"]: p for p in D.PROGRAMMES}
PARTNER_BY_SLUG = {p["slug"]: p for p in D.PARTNERS}
PILLAR_INDEX = {p["slug"]: i + 1 for i, p in enumerate(D.PILLARS)}


def programme_url(slug):
    return f"/programmes/{slug}/"


def pillar_url(slug):
    return f"/what-we-do/{slug}/"


def pillar_name(slug):
    if slug == "across-all-pillars":
        return "Across all pillars"
    return PILLAR_BY_SLUG[slug]["name"]


# ---------------------------------------------------------------------------

# Landscape-friendly frames used behind interior page titles. Each page picks
# one deterministically from its title, so the choice is stable between builds
# and neighbouring pages do not repeat the same picture.
HERO_ROTATION = ["children-community", "women-gathering", "classroom-desks", "children-yard",
                 "women-smiling", "classroom-lesson", "children-outside", "elder-smiling",
                 "classroom-friends", "boys-lorry"]


def hero_photo_key(title):
    plain = "".join(c for c in str(title) if c.isalnum())
    return HERO_ROTATION[sum(ord(c) for c in plain) % len(HERO_ROTATION)]


def page_hero(*, title, lede=None, trail=None, eyebrow_text=None, meta=None,
              variant="", actions=None, image=None, badge=None):
    crumbs = breadcrumbs(trail) if trail else ""
    eb = f'<p class="eyebrow">{esc(eyebrow_text)}</p>' if eyebrow_text else ""
    ld = f'<p class="lede">{lede}</p>' if lede else ""
    mt = f'<div class="page-hero__meta">{meta}</div>' if meta else ""
    ac = f'<div class="btn-row mt-5">{"".join(actions)}</div>' if actions else ""
    bd = badge or ""
    key = image or hero_photo_key(title)
    media = (f'<div class="page-hero__media" aria-hidden="true">'
             f'{photo(key, "21x9", sizes="100vw", eager=True, rounded=False, decorative=True)}</div>')
    return f'''
<section class="page-hero page-hero--photo {variant}">
  {media}
  <div class="container">
    {crumbs}
    <div class="page-hero__inner">
      {bd}{eb}<h1>{title}</h1>{ld}{mt}{ac}
    </div>
  </div>
</section>'''


def pillar_badge(slug, size="card"):
    """Small pillar-icon badge: quick wayfinding between programme pages."""
    pil = PILLAR_BY_SLUG.get(slug)
    if pil:
        return (f'<span class="pillar-badge pillar-badge--{size} p{PILLAR_INDEX[slug]}">'
                f'{icon(pil["icon"], "", 18)}<span>{esc(pil["name"])}</span></span>')
    return (f'<span class="pillar-badge pillar-badge--{size}">{icon("target", "", 18)}'
            f'<span>Across all pillars</span></span>')


def programme_card(p, show_pillar=False):
    pub = (f'<p class="card__public-name">Known publicly as {esc(p["public_name"])}</p>'
           if p.get("public_name") else "")
    flag = f'<span class="tag tag--muted">{esc(p["flagship"])}</span>' if p.get("flagship") else ""
    key = D.PROGRAMME_PHOTOS.get(p["slug"])
    media = (photo(key, "3x2", sizes="(min-width: 940px) 360px, 100vw", max_width=640)
             if key else "")
    cls = "card card--link card--programme" + (" card--photo" if media else "")
    return f'''
<article class="{cls}" data-facets="{p["pillar"]}">
  {media}
  <div class="card__body">
    <div class="card__top">{pillar_badge(p["pillar"])}{flag}</div>
    <h3><a class="stretched" href="{programme_url(p["slug"])}">{esc(p["short_name"])}</a></h3>
    {pub}
    <p>{esc(p["one_line"])}</p>
    <p class="card__foot"><span class="card__more">Read the programme{icon("arrow-right", "", 18)}</span></p>
  </div>
</article>'''


def pillar_card(p, index, show_programmes=False):
    """Photo-led pillar card: a picture, the pillar's name and one short line."""
    progs = [x for x in D.PROGRAMMES if x["pillar"] == p["slug"]]
    first = p["lede"].split(". ")[0].rstrip(".") + "."
    lis = ""
    if show_programmes:
        lis = '<ul class="pillar__list">' + "".join(
            f'<li><a href="{programme_url(x["slug"])}">{esc(x["short_name"])}</a></li>' for x in progs) + "</ul>"
    media = photo(D.PILLAR_PHOTOS[p["slug"]], "3x2", sizes="(min-width: 940px) 360px, 100vw", max_width=640)
    return f'''
<article class="card card--link card--photo card--pillar p{index}">
  {media}
  <div class="card__body">
    <p class="pillar__motto">{icon(p["icon"], "", 18)}{esc(p["motto"])}</p>
    <h3><a class="stretched" href="{pillar_url(p["slug"])}">{esc(p["name"])}</a></h3>
    <p>{esc(first)}</p>
    {lis}
    <p class="card__foot"><span class="card__more">{len(progs)} programmes{icon("arrow-right", "", 18)}</span></p>
  </div>
</article>'''


ROLE_ICON = {"board": ("scale", "Board of Trustees"), "adviser": ("lightbulb", "Adviser to the Board"),
             "executive": ("target", "Executive team")}


def media_src(value, default_dir, slug_ext=""):
    """A picture from the portal is a full URL or a site path; otherwise it is a file name under default_dir."""
    if value and (value.startswith("http") or value.startswith("/")):
        return value
    return f"{default_dir}{value or ''}{slug_ext}"


def person_photo(person):
    return person.get("photo") or f"/assets/img/people/{person['slug']}.jpg"


def video_thumb(video_id, item=None):
    return (item or {}).get("thumb") or f"/assets/img/video/{video_id}.jpg"


def doc_href(file):
    return file if str(file).startswith(("http", "/")) else f"/assets/documents/{file}"


def person_url(person):
    return f"/about/leadership/{person['slug']}/"


def person_card(person, group="board"):
    initials = "".join(w[0] for w in person["name"].replace("Dr ", "").split()[:2]).upper()
    ic, label = ROLE_ICON[group]
    return f'''
<article class="card card--person card--person-{group}" id="{person["slug"]}">
  <a class="person__photo" href="{person_url(person)}" tabindex="-1" aria-hidden="true">
    <img src="{person_photo(person)}" alt="" width="640" height="640" loading="lazy" decoding="async">
  </a>
  <p class="person__group" title="{esc(label)}">{icon(ic, "", 16)}<span>{esc(label)}</span></p>
  <h3>{esc(person["name"])}</h3>
  <p class="person__role">{esc(person["role"])}</p>
  <p class="person__creds">{esc(person["credentials"])}</p>
  <p>{esc(person["summary"])}</p>
  <p class="card__foot"><a class="card__more" href="{person_url(person)}">
    Read full biography{icon("arrow-right", "", 18)}</a></p>
</article>'''


def partner_card(partner):
    """Logo published only where written permission is confirmed [Partner List
    §01/§04]. Until then the partner shows as a text entry in the same card
    layout, so the grid stays even."""
    if partner.get("logo_permission") and partner.get("logo"):
        slot = (f'<div class="partner__logo-slot"><img src="{media_src(partner["logo"], "/assets/img/partners/")}" '
                f'alt="{esc(partner["name"])}" loading="lazy" decoding="async"></div>')
    else:
        slot = ('<div class="partner__logo-slot" aria-hidden="true">'
                f'{esc(partner["name"])}</div>')
    if partner.get("url"):
        name_html = (f'<a href="{partner["url"]}" target="_blank" rel="noopener">{esc(partner["name"])}'
                     f'<span class="visually-hidden"> (opens in a new tab)</span></a>')
    else:
        name_html = esc(partner["name"])
    progs = [PROGRAMME_BY_SLUG[s] for s in partner["programmes"] if s in PROGRAMME_BY_SLUG]
    links = " · ".join(f'<a href="{programme_url(x["slug"])}">{esc(x["short_name"])}</a>'
                       for x in progs)
    links_html = (f'<p class="card__meta">Works with us on: {links}</p>' if progs else "")
    return f'''
<article class="card card--partner">
  {slot}
  <p class="partner__name">{name_html}</p>
  <p>{esc(partner["description"])}</p>
  {links_html}
</article>'''


def news_card(item, with_photo=True):
    pil = f' {item["pillar"]}' if item.get("pillar") else ""
    key = D.NEWS_PHOTOS.get(item["slug"])
    media = (photo(key, "3x2", sizes="(min-width: 940px) 360px, 100vw", max_width=640)
             if (with_photo and key) else "")
    cls = "card card--link card--news" + (" card--photo" if media else "")
    return f'''
<article class="{cls}" data-facets="{esc(item["category"])}{pil}">
  {media}
  <div class="card__body">
    <p class="card__cat">{esc(item["category"])}</p>
    <h3><a class="stretched" href="/news/{item["slug"]}/">{esc(item["title"])}</a></h3>
    <p class="card__meta">{esc(item["date_display"])}</p>
    <p>{esc(item["excerpt"])}</p>
    <p class="card__foot"><span class="card__more">Read more{icon("arrow-right", "", 18)}</span></p>
  </div>
</article>'''


def story_card(item, with_photo=True):
    pil = item.get("pillar") or ""
    fmt_icon = {"Film": "film", "Photo essay": "camera", "Written": "doc"}.get(item["format"], "doc")
    key = D.STORY_PHOTOS.get(item["slug"])
    media = (photo(key, "3x2", sizes="(min-width: 940px) 360px, 100vw", max_width=640)
             if (with_photo and key) else "")
    cls = "card card--link" + (" card--photo" if media else "")
    return f'''
<article class="{cls}" data-facets="{pil} {item["format"].lower().replace(" ", "-")}">
  {media}
  <div class="card__body">
    <p class="card__cat"><span class="tag">{icon(fmt_icon, "", 16)} {esc(item["format"])}</span></p>
    <h3><a class="stretched" href="/impact/stories/{item["slug"]}/">{esc(item["title"])}</a></h3>
    <p class="card__meta">{esc(item["date_display"])}{" · " + esc(pillar_name(pil)) if pil else ""}</p>
    <p>{esc(item["excerpt"])}</p>
    <p class="card__foot"><span class="card__more">Read the story{icon("arrow-right", "", 18)}</span></p>
  </div>
</article>'''


def yt_inline(video_id, title, url):
    """Click-to-play YouTube embed. Nothing is requested from YouTube until the visitor presses play."""
    return f'''
<div class="yt" data-yt-inline="{video_id}" data-yt-title="{esc(title)}">
  <img class="yt__thumb" src="{video_thumb(video_id)}" alt="" width="960" height="540" loading="lazy" decoding="async">
  <button class="yt__btn" type="button" aria-label="Play video: {esc(title)}">
    <span class="yt__play">{icon("play", "", 34)}</span>
    <span class="yt__title">{esc(title)}</span>
    <span class="yt__hint">Plays here on the site</span>
  </button>
  <noscript><p class="small"><a href="{url}" target="_blank" rel="noopener">Watch on YouTube</a></p></noscript>
</div>'''


def external_story_card(item):
    """A story published on YouTube: plays in a window on the site, with a link to the original."""
    short = "/shorts/" in item["url"]
    return f'''
<article class="card card--story-video" data-facets="film">
  <button class="story__poster" type="button" data-yt="{item["youtube_id"]}"
          data-yt-title="{esc(item["title"])}" data-yt-url="{item["url"]}" data-yt-ratio="{"vertical" if short else "wide"}"
          aria-label="Play: {esc(item["title"])}">
    <img class="story__thumb" src="{video_thumb(item["youtube_id"], item)}" alt="" width="720" height="450" loading="lazy" decoding="async">
    <span class="yt__play">{icon("play", "", 30)}</span>
    <span class="story__src">{icon("youtube", "", 16)} YouTube</span>
  </button>
  <div class="card__body">
    <h3>{esc(item["title"])}</h3>
    <p>{esc(item["excerpt"])}</p>
    <p class="card__foot"><a class="card__more" href="{item["url"]}" target="_blank" rel="noopener">
      Open on YouTube{icon("arrow-up-right", "", 18)}</a></p>
  </div>
</article>'''


def stories_strip():
    """Home page: the people's own stories first, then the documentary."""
    ig = next(x for x in D.SITE["social"] if x["name"] == "Instagram")
    cards = "".join(external_story_card(x) for x in D.EXTERNAL_STORIES[:5])
    doc = D.DOCUMENTARY
    film = (f'<button class="film film--live" type="button" data-yt="{doc["youtube_id"]}" '
            f'data-yt-title="{esc(doc["title"])}" data-yt-url="{doc["url"]}" data-yt-ratio="wide">'
            f'<img class="film__thumb" src="{video_thumb(doc["youtube_id"], doc)}" alt="" width="960" height="540" loading="lazy" decoding="async">'
            f'<span class="film__play">{icon("play", "", 34)}</span>'
            f'<span class="film__title">{esc(doc["title"])}</span>'
            f'<span class="film__blurb">{esc(doc["blurb"])}</span></button>')
    return f'''
<section class="section section--surface">
  <div class="container">
    <div class="section-head" style="display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;max-width:none;flex-wrap:wrap">
      <div style="max-width:56ch">
        <p class="eyebrow">Stories</p>
        <h2>Stories from the field</h2>
      </div>
      <div class="btn-row">{btn("All stories", "/impact/stories/", "ghost")}
        <a class="btn btn--ghost" href="{ig["url"]}" target="_blank" rel="noopener">{icon("instagram", "btn__icon", 18)} More on Instagram</a></div>
    </div>
    <div class="grid grid--3" data-reveal>{film}{cards}</div>
  </div>
</section>'''


def doc_card(title, summary, meta, href, cta="Download PDF"):
    return f'''
<article class="card card--doc">
  <span class="doc__icon">{icon("doc", "", 22)}</span>
  <div class="doc__body">
    <h3>{esc(title)}</h3>
    <p>{esc(summary)}</p>
    <p class="doc__meta">{meta}</p>
    <p class="card__foot"><a class="card__more" href="{href}" download>
      {icon("download", "", 18)} {esc(cta)}</a></p>
  </div>
</article>'''


def get_involved_grid(exclude=None, teaser=False):
    cards = []
    for g in D.GET_INVOLVED:
        if g["slug"] == exclude:
            continue
        url = "/donate/" if g["slug"] == "donate" else f'/get-involved/{g["slug"]}/'
        key = D.GET_INVOLVED_PHOTOS.get(g["slug"])
        media = photo(key, "3x2", sizes="(min-width: 940px) 280px, 50vw", max_width=640) if key else ""
        text = g["teaser"] if teaser else g["summary"]
        cards.append(f'''
<article class="card card--link card--photo card--involve">
  {media}
  <div class="card__body">
    <span class="pillar__icon">{icon(g["icon"], "", 26)}</span>
    <h3><a class="stretched" href="{url}">{esc(g["title"])}</a></h3>
    <p>{esc(text)}</p>
    <p class="card__foot"><span class="card__more">{esc(g["cta"])}{icon("arrow-right", "", 18)}</span></p>
  </div>
</article>''')
    return f'<div class="grid grid--4">{"".join(cards)}</div>'


def donate_band():
    return f'''
<section class="cta-band cta-band--navy">
  <div class="container cta-band__inner">
    <div>
      <h2>Recurring giving lets us commit to a child for a full academic year</h2>
      <p>One-off or monthly gifts, any amount, by card or bank transfer. Every gift is receipted
         with our name and registration number.</p>
    </div>
    <div class="cta-band__actions">
      {btn("Donate", "/donate/", "cta")}
      {btn("Other ways to help", "/get-involved/", "ghost-light", None)}
    </div>
  </div>
</section>'''


def newsletter_band():
    return f'''
<section class="section section--navy">
  <div class="container">
    <div class="grid grid--split">
      <div>
        {section_head("Keep up with the work", "A short email when there is something real to report — "
                      "a programme launching, a report published, a story worth your time. "
                      "No more than we would want to receive ourselves.",
                      eyebrow_text="Newsletter")}
      </div>
      <div>{newsletter_form()}</div>
    </div>
  </div>
</section>'''


def contact_strip():
    """One line, not a repeated contact block: the footer already carries the
    full details and the Contact page is the canonical home for them."""
    return '''
<section class="section section--tight section--surface">
  <div class="container">
    <p class="contact-line mb-0">Questions? <a href="/contact/">Contact us</a></p>
  </div>
</section>'''


# ---------------------------------------------------------------------------
# Photography
#
# photo() records which (image, aspect ratio) pairs a page actually asks for.
# build.py then generates exactly those derivatives and nothing else — no
# unused bytes are shipped, and no crop is produced that the site never shows.
# ---------------------------------------------------------------------------

REQUESTED = set()

RATIOS = {
    "21x9": (21, 9), "16x9": (16, 9), "3x2": (3, 2), "4x3": (4, 3),
    "1x1": (1, 1), "4x5": (4, 5), "3x4": (3, 4), "2x3": (2, 3),
}

WIDTHS = [400, 640, 960, 1400]


# The widest derivative worth generating for each crop. A square tile in a
# four-across band is never displayed above ~400 CSS px, so shipping a 1400px
# version of it would be pure waste on a metered connection.
DEFAULT_MAX = {"1x1": 640, "4x5": 960, "3x4": 960, "2x3": 960, "4x3": 960}


def photo(key, ratio="16x9", *, sizes="(min-width: 940px) 620px, 100vw",
          eager=False, caption=None, cls="", focus=None, rounded=True,
          max_width=None, decorative=False):
    """A responsive, art-directed image. WebP first, JPEG fallback.

    The crop anchor defaults to the one recorded against the photograph, so a
    portrait frame cropped to a landscape slot keeps the subject's face rather
    than trimming the top of their head."""
    meta = D.PHOTOS.get(key)
    if not meta:
        raise KeyError(f"unknown photo: {key}")
    focus = focus or meta.get("focus", "center")
    cap_w = max_width or DEFAULT_MAX.get(ratio, 1400)
    widths = [n for n in WIDTHS if n <= cap_w] or [WIDTHS[0]]
    REQUESTED.add((key, ratio, focus, cap_w))

    w, h = RATIOS[ratio]
    base = f"/assets/img/photos/{key}-{ratio}-{focus}"
    webp = ", ".join(f"{base}-{n}.webp {n}w" for n in widths)
    jpg = ", ".join(f"{base}-{n}.jpg {n}w" for n in widths)
    fallback_w = widths[-1]
    loading = ("" if eager else ' loading="lazy"')
    priority = ' fetchpriority="high" decoding="sync"' if eager else ' decoding="async"'
    cap = (f'<figcaption class="photo__caption">{caption}</figcaption>' if caption else "")
    r = "" if rounded else " photo--square-corners"

    return f'''<figure class="photo{r} {cls}" style="--photo-ratio:{w} / {h}">
  <picture>
    <source type="image/webp" srcset="{webp}" sizes="{sizes}">
    <img src="{base}-{fallback_w}.jpg" srcset="{jpg}" sizes="{sizes}"
         width="{w * 100}" height="{h * 100}" alt="{"" if decorative else esc(meta["alt"])}"{loading}{priority}>
  </picture>{cap}
</figure>'''


def photo_credit_line():
    return (f'Photography: {esc(D.PHOTO_CREDIT)}. Published with the consent of the people shown; '
            f'if you appear in an image here and would like it removed, '
            f'<a href="/contact/?subject=general">tell us</a> and it will come down promptly.')
