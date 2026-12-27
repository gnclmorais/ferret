# Rails → static site migration: status and plan

Last updated: 2026-12-27. This note is for picking the work up again later.

## Goal

Replace the Rails app on Fly (https://maps.marionmiclet.com) with a **read-only static site**,
released through GitHub and published on **GitHub Pages**.

Decisions already made:

- **No editor, no sign-in, no admin.** From launch the site is read-only.
- **The code is public; the content source files stay in S3.** The JSON and original covers live under
  `content/` in the private bucket. GitHub Actions downloads them at build time, using a read-only role
  that only `master` can assume. What the site publishes is still public. The owner has confirmed the
  rights are fine.
- **The first version matches the current look and behaviour.** Redesigns can come later.
- **Launch without analytics.** Cloudflare Web Analytics can be a small follow-up PR.

## Where things are

| What | Path |
|---|---|
| This worktree (branch `rewrite-to-static`, from `master` at `169ff42`) | `~/Development/gnclmorais/ferret/rewrite-to-static` |
| The new site (Astro) | `site/` in this worktree |
| Deploy workflow | `.github/workflows/pages.yml` |
| Real content used by the deploy | `content/` in the private S3 bucket `mapped-out-tv` (`eu-west-2`) |
| Local copy of the real content (ignored by Git) | `site/.local-content/` |
| Made-up test content (committed with the site) | `site/fixtures/content/` |
| Snapshot of the live site (pages, data, 22 cover images) | `~/Development/gnclmorais/ferret-live-snapshot-2026-12-03/` |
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

Astro 7 static site, Bulma 0.7.5 (same as the live site), Font Awesome icons as inline SVG.

- Pages: home (books), book pages, `/maps`, map pages, About, Privacy, Terms, 404, `sitemap.xml`,
  `robots.txt`. URLs are the same as today (`/maps/6`, `/books/1`, …).
- Map page: list built into the HTML, tag filters, Google map with numbered markers, info cards,
  list ↔ map linking, zoom reset, "Where am I?".
- Covers converted to responsive WebP at build time (9.1 MB → 2.4 MB).
- Content is validated at build time (each book's maps must exist; a map belongs to at most one book).

Verified: builds with test and real content, 0 type errors, `/ferret` base path works, the main pages
match the live site. In headless Chrome with the real key: markers, info cards, list/map linking, tag
filters, zoom reset and "Where am I?" on desktop, and the map on a phone-sized screen. The places list is
hidden on phones, as on the old site.

**Not verified yet:** the AWS login, S3 download and publishing (they only run on `master`), and that
GitHub Pages serves both `/maps` and `/maps/` (the build writes a copy of each page for the second).

Don't run a build while a dev server is open: its map pages fail until it's restarted.

Small changes from the live site: "Privacy Police" → "Privacy Policy"; no sign-in link.

## Plan / next steps

1. **Open a PR** for `rewrite-to-static`.
2. **Turn on GitHub Pages** with GitHub Actions as the source.
3. **Merge**, which publishes the preview at `gnclmorais.github.io/ferret`. Check it there.
4. **Changing content later**: upload to `content/` in S3, then run the "Static site" workflow by hand.
5. **After launch**: remove `localhost` from the Google Maps key's allowed websites.
6. **Content tidy-up**: the newsletter link is gone (TinyLetter shut down); the privacy policy and
   Twitter links stay as they are. Still to decide: "Coming out May 2019" on the About page.
7. **Optional: private database backup** from `mapped-out-tv-db`, kept *out of the repo* (it has
   personal data), only to check for unpublished maps.
8. **Switch the domain**, in this order (the live site sends two-year HSTS, so expect a short outage
   until the Pages certificate is issued):
   1. Verify `marionmiclet.com` in the GitHub account's Pages settings, so nobody else can claim it.
   2. Set `maps.marionmiclet.com` as the custom domain in the repo's Pages settings.
   3. In Cloudflare, replace the A/AAAA records with a DNS-only CNAME to `gnclmorais.github.io`.
   4. Run the "Static site" workflow by hand. Until then, styles and links still point at `/ferret`.
   5. Once the certificate is ready, enforce HTTPS and run the workflow again, so canonical URLs use
      `https://`.
   - Rollback: A `66.241.124.94`, AAAA `2a09:8280:1::6:d242`.
9. **Retire Rails and Fly** (only after the new site has been live a while): tag `rails-final`,
   remove the Rails code, then delete the Fly apps `mapped-out-tv` and `mapped-out-tv-db`. **Keep the
   S3 bucket**: the new site's content is in `content/`. Only the old Rails images can go. Each deletion needs an explicit go-ahead.
10. **Later, optional**: Cloudflare Web Analytics; move markers to `AdvancedMarkerElement` (needs a
    Map ID).

Deploy settings in GitHub: variables `AWS_ROLE_ARN` and `PUBLIC_GOOGLE_MAPS_API_KEY`, and the secret
`CONTENT_ARTIFACT_KEY`. The secret is a random value that encrypts the content while it passes between
jobs; to rotate it, set any new random value.

## Background

- Earlier fix (2026-12-03): the site was down because the Fly app had no IPv4. A shared IPv4
  (`66.241.124.94`) was allocated and the Cloudflare A record updated.
- Fly's last deploy was June 2023; the repo has no `fly.toml` or Dockerfile.
