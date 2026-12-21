#!/usr/bin/env python3
"""Fetch the published content from the admin portal's database into content/published.json.

Run by the host before build.py. Needs SUPABASE_URL and SUPABASE_ANON_KEY (both public values; the
published row is readable by anyone, because it is the website's own text). With neither set, nothing is
fetched and the site builds from the content in saf/data.py alone. If they ARE set and the fetch fails,
the build fails, so a broken connection can never publish a site with the edits missing.
"""
import json
import os
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "content", "published.json")

url, key = os.environ.get("SUPABASE_URL", "").rstrip("/"), os.environ.get("SUPABASE_ANON_KEY", "")
if not url or not key:
    print("fetch_content: SUPABASE_URL / SUPABASE_ANON_KEY not set; building from saf/data.py only")
    sys.exit(0)

req = urllib.request.Request(url + "/rest/v1/site_content?id=eq.published&select=data",
                             headers={"apikey": key, "Authorization": "Bearer " + key, "User-Agent": "saf-site-build"})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        rows = json.load(r)
except urllib.error.HTTPError as exc:
    if exc.code == 404:      # the editor's tables have not been created yet
        print("fetch_content: the editor database is not set up yet; building from saf/data.py only")
        sys.exit(0)
    print("fetch_content: FAILED to read published content:", exc)
    sys.exit(1)
except Exception as exc:
    print("fetch_content: FAILED to read published content:", exc)
    sys.exit(1)

doc = rows[0]["data"] if rows else {}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(doc, fh, ensure_ascii=False)
print("fetch_content: %d data, %d texts, %d images, %d seo edits" % (
    len(doc.get("data", {})), len(doc.get("texts", {})), len(doc.get("images", {})), len(doc.get("seo", {}))))
