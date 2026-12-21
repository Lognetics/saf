# -*- coding: utf-8 -*-
"""Pages created in the admin portal (data.CUSTOM_PAGES)."""

from . import data as D
from .layout import esc, btn
from .components import page_hero, photo, yt_inline, donate_band
from .cms import ytid


def custom_page(p):
    sections = []
    for i, sec in enumerate(p.get("sections") or []):
        style = sec.get("style") or "plain"
        cls = {"tinted": "section section--surface", "navy": "section section--navy"}.get(style, "section")
        paras = "".join(f"<p>{x}</p>" for x in (sec.get("body") or []) if str(x).strip())
        head = f'<h2>{esc(sec["heading"])}</h2>' if sec.get("heading") else ""
        button = ""
        if sec.get("button_label") and sec.get("button_url"):
            button = f'<div class="btn-row mt-4">{btn(sec["button_label"], sec["button_url"], "cta" if style == "navy" else "primary")}</div>'
        video = ""
        vid = ytid(sec.get("video") or "")
        if vid:
            video = yt_inline(vid, sec.get("heading") or p["title"], sec["video"])
        media = ""
        key = sec.get("photo")
        if key and key in D.PHOTOS:
            media = photo(key, "4x3", sizes="(min-width: 880px) 540px, 100vw")
        text = f'<div class="prose">{head}{paras}{video}{button}</div>'
        if media:
            left, right = (text, media) if (sec.get("layout") or "text-left") == "text-left" else (media, text)
            inner = f'<div class="grid grid--split">{f"<div>{left}</div>" if left is text else left}{f"<div>{right}</div>" if right is text else right}</div>'
        else:
            inner = f'<div class="measure">{text}</div>'
        sections.append(f'<section class="{cls}"><div class="container">{inner}</div></section>')
    body = "".join(sections) or '<section class="section"><div class="container"><p class="muted">This page has no content yet.</p></div></section>'
    return page_hero(
        title=esc(p["title"]),
        lede=esc(p["lede"]) if p.get("lede") else None,
        eyebrow_text=p.get("eyebrow") or None,
        image=p.get("hero") if p.get("hero") in D.PHOTOS else None,
        trail=[("Home", "/"), (p["title"], None)],
    ) + body + donate_band()
