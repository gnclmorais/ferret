# Rails → static site migration: status and plan

Last updated: 2026-12-27. This note is for picking the work up again later.

## Goal

Replace the Rails app on Fly with a **read-only static site**, released through GitHub and published
on **GitHub Pages**.

**Status: live since 2026-12-27** at https://maps.marionmiclet.com. The Rails code is no
longer on `master`; it's kept under the `rails-final` tag. The old app is stopped on Fly, not deleted,
so it can still be a fallback. What's left is under "Next steps".

Decisions already made:

- **No editor, no sign-in, no admin.** The site is read-only.
- **The code is public; the content source files stay in S3.** The JSON and original covers live under
  `content/` in the private bucket. GitHub Actions downloads them at build time, using a read-only role
  that only `master` can assume. What the site publishes is still public. The owner has confirmed the
  rights are fine.
- **The first version matches the old look and behaviour.** Redesigns can come later.
- **Launched without analytics.** Cloudflare Web Analytics can be a small follow-up PR.

## Where things are

| What | Path |
|---|---|
| Worktree used for this work (start new branches from `origin/master`) | `~/Development/gnclmorais/ferret/rewrite-to-static` |
| The new site (Astro) | `site/` |
| Deploy workflow | `.github/workflows/pages.yml` |
| Real content used by the deploy | `content/` in the private S3 bucket `mapped-out-tv` (`eu-west-2`) |
| Local copy of the real content (ignored by Git) | `site/.local-content/` |
| Made-up test content (committed with the site) | `site/fixtures/content/` |
| Snapshot of the old site (pages, data, 22 cover images) | `~/Development/gnclmorais/ferret-live-snapshot-2026-12-03/` |
| Script that made the snapshot | `~/Development/gnclmorais/ferret-live-snapshot-2026-12-03/tools/snapshot.py` |
| Script that turned the snapshot into the site's content | `~/Development/gnclmorais/ferret-live-snapshot-2026-12-03/tools/import-snapshot.mjs` |

Notes on the snapshot:

- `REPORT.md` inside it summarises the content: 2 books, 20 maps, 716 pins, 167 tags.
- Check it with `shasum -a 256 -c SHA256SUMS` from inside the folder (the `tools/` folder was added
  afterwards and isn't in the list).
- **Never commit `site-assets/`.** It's the old site's CSS/JS and contains the public Google Maps key.
- The snapshot only covers what the public site shows. Unpublished maps (IDs 1–5 and 9 are missing)
  would only be in the Fly database.

## Running the new site

Node 24 (see `site/.node-version`).

```sh
cd ~/Development/gnclmorais/ferret/rewrite-to-static/site
npm install
npm run dev                # test content
npm run dev:real           # real content from .local-content/
npm run build              # or build:real
npm run check              # type checks
```

If `.local-content/` is missing, copy the `content/` folder from S3 into it. Or recreate the original
import from the snapshot, without any later changes made in S3 (run from `site/`):

```sh
node ~/Development/gnclmorais/ferret-live-snapshot-2026-12-03/tools/import-snapshot.mjs ~/Development/gnclmorais/ferret-live-snapshot-2026-12-03
```

To see the Google map locally, put `PUBLIC_GOOGLE_MAPS_API_KEY=...` in `site/.env` (ignored by
Git). Without a key the map area shows a message and everything else still works.

Other settings: `CONTENT_DIR` (defaults to `fixtures/content`), `BASE_PATH` (e.g. `/ferret` for the
`gnclmorais.github.io/ferret` preview) and `SITE_URL`. See `site/README.md`.

## What's built

Astro 7 static site, Bulma 0.7.5 (same as the old site), Font Awesome icons as inline SVG.

- Pages: home (books), book pages, `/maps`, map pages, About, Privacy, Terms, 404, `sitemap.xml`,
  `robots.txt`. URLs are the same as on the old site (`/maps/6`, `/books/1`, …).
- Map page: list built into the HTML, tag filters, Google map with numbered markers, info cards,
  list ↔ map linking, zoom reset, "Where am I?".
- Covers converted to responsive WebP at build time (9.1 MB → 2.4 MB).
- Content is validated at build time (each book's maps must exist; a map belongs to at most one book).

Verified: builds with test and real content, 0 type errors, `/ferret` base path works, the main pages
match the old site. In headless Chrome with the real key: markers, info cards, list/map linking, tag
filters, zoom reset and "Where am I?" on desktop, and the map on a phone-sized screen. The places list is
hidden on phones, as on the old site.

Verified on the live domain (2026-12-27): all 28 pages, 716 pins and 57 internal links and assets; the
map and its info cards at desktop and phone sizes; HTTP → HTTPS; URLs with and without a trailing `/`;
and the redirect from `gnclmorais.github.io/ferret`.

**Not verified yet:** "Where am I?" on a real phone.

Don't run a build while a dev server is open: its map pages fail until it's restarted.

Small changes from the old site: "Privacy Police" → "Privacy Policy"; no sign-in link; no newsletter
link (TinyLetter shut down); the About page says the books are out.

## Changing content

Upload to `content/` in S3, then run the "Static site" workflow by hand from GitHub's Actions tab.
Changes to `site/` on `master` are published automatically.

## Next steps

1. **Google Maps key**: remove `localhost` from its allowed websites. Use a separate key for local work.
2. **Optional: private database backup** from `mapped-out-tv-db`, kept *out of the repo* (it has
   personal data), only to check for unpublished maps. Do this before deleting anything on Fly.
3. **Delete the Fly apps** `mapped-out-tv` and `mapped-out-tv-db` (only after the new site has been live
   for a few weeks). **Keep the S3 bucket**: the new site's content is in `content/`. Only the old Rails
   images can go. Each deletion needs an explicit go-ahead.
4. **Later, optional**: Cloudflare Web Analytics; move markers to `AdvancedMarkerElement` (needs a
   Map ID).

## Domain and deploy settings

- `marionmiclet.com` is verified in the GitHub account's Pages settings, so nobody else can claim it.
  Keep its TXT record in Cloudflare.
- `maps.marionmiclet.com` is a DNS-only CNAME to `gnclmorais.github.io`. It's the custom domain in the
  repo's Pages settings, with HTTPS enforced. GitHub issues the certificate (first one expires
  2027-03-27) and should renew it automatically.
- If a certificate gets stuck, remove the custom domain in the Pages settings and add it back. That
  fixed it at launch: the domain had been set before the DNS pointed to GitHub, and no certificate had
  been requested an hour later.
- Rollback while the Fly apps still exist: start the database, then the app. Then replace the CNAME
  with DNS-only A `66.241.124.94` and AAAA `2a09:8280:1::6:d242`. Browsers may insist on HTTPS (the
  old site sent two-year HSTS), so check that Fly's certificate is still valid first.

Deploy settings in GitHub: variables `AWS_ROLE_ARN` and `PUBLIC_GOOGLE_MAPS_API_KEY`, and the secret
`CONTENT_ARTIFACT_KEY`. The secret is a random value that encrypts the content while it passes between
jobs; to rotate it, set any new random value.

## Background

- Earlier fix (2026-12-03): the site was down because the Fly app had no IPv4. A shared IPv4
  (`66.241.124.94`) was allocated and the Cloudflare A record updated.
- Fly's last deploy was June 2023; the repo has no `fly.toml` or Dockerfile.
