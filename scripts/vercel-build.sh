#!/bin/sh
# Build the site on Vercel: fetch the portal's published content, then generate the static site into dist/.
set -e
python3 -m venv .venv
.venv/bin/pip install --quiet -r requirements.txt
.venv/bin/python scripts/fetch_content.py
.venv/bin/python build.py
