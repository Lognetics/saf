# Site editor (admin portal)

A private editor at `/admin/` lets the Foundation change the website without a developer.

## How it works

```
 client edits in /admin/  ->  draft saved in Supabase  ->  Publish
   ->  Vercel function api/publish.js copies draft to "published" and calls a Vercel Deploy Hook
   ->  Vercel runs scripts/vercel-build.sh:
         scripts/fetch_content.py   reads the published JSON from Supabase into content/published.json
         build.py                   applies it (saf/cms.py) and generates the static site into dist/
   ->  live site updates in 1 to 2 minutes
```

The public site stays 100% static. Visitors never touch Supabase.

## What can be edited

| Kind | How | Stored as |
|---|---|---|
| Any heading, paragraph, list item, caption on any page | click it in the page editor | `texts` (key = hash of the original wording; `key@/page/` for "this page only") |
| Any photograph slot on any page | click it, choose from the library | `images` (key = slot id) |
| Page title and search description | panel in the page editor | `seo` |
| People, partners, news, stories, videos, projects, programmes, contact, social, donations, bank details, policies, publications, and every other content list in `saf/data.py` | forms under "Content" | `data` (whole-variable replacements of `saf/data.py` names) |
| Photo library (upload, replace, describe) | Photo library | `data.PHOTOS` |

Uploaded pictures and PDFs go to the Supabase Storage bucket `media`; the build downloads them into the site.

## Files

- `saf/cms.py` content layer used by the build (apply data, find editable text blocks, photo slots, SEO, uploads).
- `portal/` the editor (plain HTML/JS, no build step); copied to `dist/admin/` by `build.py`.
- `supabase/setup.sql` tables, access rules, storage bucket, first owner (run once in the Supabase SQL editor).
- `api/publish.js`, `api/admins.js` Vercel functions (publish; manage who can sign in). They use the secret key and deploy hook from Vercel environment variables.
- `scripts/fetch_content.py`, `scripts/vercel-build.sh` build steps. `photo-cache/` generated image sizes, kept so a text-only publish takes seconds.
- `content/published.json` written at build time (not committed).

## Developer notes

- Edits to text are tied to the ORIGINAL wording. If you change that wording in code, the old edit stops matching and the
  dashboard shows it under "Heads up". Edits to structured data (`data`) replace the whole variable, so a variable the
  client has edited no longer follows later code changes to it; untouched variables still do.
- `python3 build.py` with no content builds the site exactly as before. `SAF_CONTENT=/path/to.json python3 build.py` builds from a test document.
- Programmes, pillars, the navigation and the page set are fixed in code; their words and pictures are editable.

## Set-up (already done for this project)

1. Supabase: run `supabase/setup.sql`; create the `media` bucket (the SQL does this) and the first owner user.
2. `portal/config.js` holds the project address and the public (publishable) key.
3. Vercel environment variables (production): `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key), `SUPABASE_SECRET_KEY`,
   `VERCEL_DEPLOY_HOOK` (Settings, Git, Deploy Hooks). To rotate the secret key: create a new one in Supabase, update
   `SUPABASE_SECRET_KEY` in Vercel, redeploy.
