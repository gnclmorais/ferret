# Maps & Rec: static site

A read-only, static version of [maps.marionmiclet.com](https://maps.marionmiclet.com), built with
[Astro](https://docs.astro.build). It replaces the Rails app in the rest of this repo; there's no editor,
login or database.

## Commands

Run these from `site/`, with Node 24 (see `.node-version`).

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Start a local dev server with the test data |
| `npm run build` | Build to `dist/` with the test data |
| `npm run check` | Type-check the project |
| `npm test` | Build with the test data and run all the tests below |
| `npm run fixtures` | Regenerate the test data in `fixtures/content/` |
| `npm run dev:real` / `npm run build:real` | The same as `dev` / `build`, using a copy of the S3 `content/` folder in `.local-content/` |

## Tests

GitHub runs these on every pull request that changes the site, and before each deploy.

| Command | What it checks |
|---|---|
| `npm run test:site` | The built site in `dist/`: every page, list, pin, cover and internal link. Build first |
| `npm run test:content` | Mistakes in the content stop the build |
| `npm run test:browser` | The map page in Chrome: markers, info cards, tag filters, "Reset zoom", "Where am I?" |
| `npm run test:site:real` | The same as `test:site`, after `build:real`. The deploy runs it on the real content |

The browser tests need Chrome installed. They use a fake Google Maps (`tests/browser/fake-google-maps.js`), so
they need no key, but they won't notice a change on Google's side.

## Content

- `fixtures/content/` holds made-up test data, so the site builds without the real content.
- The real content is in a private S3 bucket, under `content/`. The deploy workflow downloads it to
  `.local-content/`, which is ignored by Git. After changing it in S3, run the "Static site" workflow by hand.
- `src/content.config.ts` defines the format and checks it at build time. A pin's number on the map is its
  position in the map's `pins` array.

## Settings

Set these as environment variables, or in a `.env` file for local development.

| Variable | Default | Purpose |
|---|---|---|
| `PUBLIC_GOOGLE_MAPS_API_KEY` | _(none)_ | Google Maps key. Without it, map pages show a message instead of the map. The key is public in the built JavaScript, so restrict it to the site's domains and the Maps JavaScript API. |
| `CONTENT_DIR` | `fixtures/content` | Which content to build |
| `SITE_URL` | `https://maps.marionmiclet.com` | Used for canonical URLs, social metadata and the sitemap |
| `BASE_PATH` | `/` | Set to `/ferret` when serving from `gnclmorais.github.io/ferret/` |

## Package overrides

`package.json` forces patched versions of `css-select` and `css-what`, which Astro installs through `svgo`.
Remove the `overrides` block once `svgo` itself uses `css-select` 7 and `css-what` 8.1 or later. Don't run
`npm audit fix --force`: without the overrides, it would downgrade Astro.
