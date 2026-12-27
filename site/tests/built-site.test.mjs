// Checks the finished site in dist/ against the content it was built from.
// Build first, with the same CONTENT_DIR, SITE_URL and BASE_PATH.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const content = path.resolve(root, process.env.CONTENT_DIR || 'fixtures/content');
const site = process.env.SITE_URL || 'https://maps.marionmiclet.com';
const base = (process.env.BASE_PATH || '/').replace(/\/$/, '');

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const books = readJson(path.join(content, 'books.json'));
const maps = Object.fromEntries(
  readdirSync(path.join(content, 'maps'))
    .filter((file) => file.endsWith('.json') && !file.startsWith('.'))
    .map((file) => [path.basename(file, '.json'), readJson(path.join(content, 'maps', file))]),
);
const paths = [
  '/',
  ...['/books', '/maps', '/about', '/legal/privacy', '/legal/terms'],
  ...books.map((book) => `/books/${book.id}`),
  ...Object.keys(maps).map((id) => `/maps/${id}`),
];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ENTITIES[name]);

const isFile = (file) => existsSync(file) && statSync(file).isFile();
const page = (sitePath) => readFileSync(path.join(dist, sitePath === '/' ? 'index.html' : `${sitePath}.html`), 'utf8');

/** The file GitHub Pages would serve for a path, without the base path. */
function served(sitePath) {
  const file = path.join(dist, decodeURIComponent(sitePath));
  return [file, `${file}.html`, path.join(file, 'index.html')].find(isFile);
}

test('every page exists, with and without a trailing slash', () => {
  for (const sitePath of paths) {
    assert.ok(served(sitePath), `${sitePath} is missing`);
    assert.ok(isFile(path.join(dist, sitePath, 'index.html')), `${sitePath}/ is missing`);
  }
  assert.ok(isFile(path.join(dist, '404.html')), 'the 404 page is missing');
});

test('there are no unexpected book or map pages', () => {
  const ids = (folder) =>
    readdirSync(path.join(dist, folder))
      .filter((file) => file.endsWith('.html') && file !== 'index.html')
      .map((file) => path.basename(file, '.html'))
      .sort();
  assert.deepEqual(ids('books'), books.map((book) => book.id).sort());
  assert.deepEqual(ids('maps'), Object.keys(maps).sort());
});

test('each map page has all its pins, in order', () => {
  for (const [id, map] of Object.entries(maps)) {
    const html = page(`/maps/${id}`);
    const data = JSON.parse(html.match(/id="map-data"[^>]*>(.*?)<\/script>/s)[1]);
    assert.deepEqual(
      data,
      map.pins.map(({ name, address, lat, lng }) => ({ name: name.trim(), address: address.trim(), lat, lng })),
      `map ${id}: the map's pins differ from the content`,
    );
    const list = [...html.matchAll(/data-tags="([^"]*)".*?has-text-weight-bold">(.*?)<\/span>\s*<br>(.*?)<\/p>/gs)];
    assert.deepEqual(
      list.map(([, tags, name, address]) => ({ name: decode(name).trim(), address: decode(address).trim(), tags: JSON.parse(decode(tags)) })),
      map.pins.map(({ name, address, tags }) => ({ name: name.trim(), address: address.trim(), tags: tags.map((tag) => tag.trim()) })),
      `map ${id}: the list differs from the content`,
    );
  }
});

test('the lists of books and maps are complete, in order', () => {
  const cards = (sitePath) =>
    [...page(sitePath).matchAll(/<a href="([^"]*\/(?:books|maps)\/\d+)">.*?<p class="title[^"]*">(.*?)<\/p>/gs)].map(
      ([, link, name]) => ({ link, name: decode(name).trim() }),
    );
  const mapCards = (ids) => ids.map((id) => ({ link: `${base}/maps/${id}`, name: maps[id].name.trim() }));
  const byId = (a, b) => Number(a) - Number(b);

  const sortedBooks = [...books].sort((a, b) => byId(a.id, b.id));
  const bookCards = sortedBooks.map((book) => ({ link: `${base}/books/${book.id}`, name: book.name.trim() }));
  assert.deepEqual(cards('/'), bookCards, 'home page');
  assert.deepEqual(cards('/books'), bookCards, '/books');

  for (const book of books) assert.deepEqual(cards(`/books/${book.id}`), mapCards(book.maps), `book ${book.id}`);

  const inBooks = sortedBooks.flatMap((book) => book.maps);
  const others = Object.keys(maps).filter((id) => !inBooks.includes(id)).sort(byId);
  assert.deepEqual(cards('/maps'), mapCards([...inBooks, ...others]), '/maps');
});

test('each book and map page has its name as the heading', () => {
  const heading = (sitePath) => decode(page(sitePath).match(/<h1[^>]*>(.*?)<\/h1>/s)[1]).trim();
  for (const book of books) assert.equal(heading(`/books/${book.id}`), book.name.trim());
  for (const [id, map] of Object.entries(maps)) assert.equal(heading(`/maps/${id}`), map.name.trim());
});

test('covers are shown', () => {
  for (const [id, map] of Object.entries(maps)) {
    if (map.cover) assert.match(decode(page(`/maps/${id}`)), /url\("[^"]+\.webp"\)/, `map ${id} has no cover`);
  }
  const images = [...page('/').matchAll(/<div class="card-image">.*?<img[^>]+src="[^"]+"/gs)];
  assert.equal(images.length, books.filter((book) => book.cover).length, 'home page book covers');
});

test('internal links, images, styles and scripts all work', () => {
  let checked = 0;
  for (const sitePath of [...paths, '/404']) {
    const html = page(sitePath);
    const pageUrl = `${site}${base}${sitePath}`;
    const found = [
      ...[...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => decode(match[1])),
      ...[...html.matchAll(/\ssrcset="([^"]*)"/g)].flatMap((match) =>
        decode(match[1]).split(',').map((part) => part.trim().split(/\s+/)[0]),
      ),
      ...[...decode(html).matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]),
    ];
    for (const link of found) {
      const url = new URL(link, pageUrl);
      if (url.origin !== new URL(site).origin) continue;
      assert.ok(url.pathname.startsWith(`${base}/`), `${sitePath} links to ${link}, outside ${base}/`);
      assert.ok(served(url.pathname.slice(base.length)), `${sitePath} links to ${link}, which doesn't exist`);
      checked += 1;
    }
  }
  assert.ok(checked > paths.length, 'no links were found');
});

test('canonical URLs and the sitemap use the public address', () => {
  const sitemap = readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  for (const sitePath of [...books.map((book) => `/books/${book.id}`), ...Object.keys(maps).map((id) => `/maps/${id}`)]) {
    assert.ok(page(sitePath).includes(`<link rel="canonical" href="${site}${base}${sitePath}"`), `canonical of ${sitePath}`);
    assert.ok(sitemap.includes(`<loc>${site}${base}${sitePath}</loc>`), `${sitePath} is missing from the sitemap`);
  }
});
