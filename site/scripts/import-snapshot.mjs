#!/usr/bin/env node
// Imports the real content from a snapshot of the old Rails site into
// .local-content/ (ignored by Git), in the format src/content.config.ts expects.
//
//   npm run import:snapshot -- <snapshot folder> [output folder]
//   CONTENT_DIR=.local-content npm run build
//
// The snapshot folder is the one saved from the live site, with data/books.json,
// data/maps/<id>.json and images/.
import { rmSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [snapshotArg, outArg = '.local-content'] = process.argv.slice(2);
if (!snapshotArg) {
  console.error('Usage: npm run import:snapshot -- <snapshot folder> [output folder]');
  process.exit(1);
}

const snapshot = path.resolve(snapshotArg);
const target = path.resolve(outArg);
// Build the import next to the target and swap it in at the end, so a failed
// import leaves the previous one alone.
const out = `${target}.importing-${process.pid}`;
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

function coverName(kind, id, source) {
  return `${kind}-${id}${path.extname(source).toLowerCase()}`;
}

function toNumber(value, label) {
  const n = Number(value);
  if (value === null || value === '' || !Number.isFinite(n)) throw new Error(`${label} isn't a number: ${value}`);
  return n;
}

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

// The target gets replaced, so only accept a new or empty folder, or an earlier import.
async function checkTarget() {
  const source = await realpath(snapshot);
  const existing = await realpath(target).catch(() => null);
  for (const folder of existing ? [target, existing] : [target]) {
    if (contains(folder, source) || contains(source, folder)) {
      throw new Error(`The output folder overlaps the snapshot: ${target}`);
    }
  }
  if (!existing) return;
  const entries = (await readdir(target)).filter((name) => name !== '.DS_Store');
  const isImport = entries.includes('books.json') && entries.every((name) => ['books.json', 'maps', 'covers'].includes(name));
  if (entries.length > 0 && !isImport) {
    throw new Error(`${target} has other files in it, so it won't be replaced`);
  }
}

const oldBooks = await readJson(path.join(snapshot, 'data', 'books.json'));
const mapFiles = (await readdir(path.join(snapshot, 'data', 'maps'))).filter((f) => f.endsWith('.json'));

await checkTarget();
process.on('exit', () => rmSync(out, { recursive: true, force: true }));
await mkdir(path.join(out, 'maps'), { recursive: true });
await mkdir(path.join(out, 'covers'), { recursive: true });

const books = [];
for (const book of oldBooks) {
  const entry = { id: String(book.id), name: book.name, maps: book.map_ids.map(String) };
  if (book.cover_image) {
    const name = coverName('book', book.id, book.cover_image);
    await copyFile(path.join(snapshot, book.cover_image), path.join(out, 'covers', name));
    entry.cover = `./covers/${name}`;
  }
  books.push(entry);
}
await writeFile(path.join(out, 'books.json'), JSON.stringify(books, null, 2) + '\n');

let pinCount = 0;
let imageCount = books.filter((b) => b.cover).length;
for (const file of mapFiles) {
  const old = await readJson(path.join(snapshot, 'data', 'maps', file));
  const pins = [...old.pins]
    .sort((a, b) => a.position - b.position)
    .map((pin) => ({
      name: pin.name,
      address: pin.place.address,
      lat: toNumber(pin.place.lat, `Map ${old.id}, pin "${pin.name}" latitude`),
      lng: toNumber(pin.place.lng, `Map ${old.id}, pin "${pin.name}" longitude`),
      googlePlaceId: pin.place.google_place_id,
      tags: pin.tagged_pins.map((t) => t.name),
    }));
  const entry = { name: old.name, description: old.description ?? '', pins };
  if (old.cover_image) {
    const name = coverName('map', old.id, old.cover_image);
    await copyFile(path.join(snapshot, old.cover_image), path.join(out, 'covers', name));
    entry.cover = `../covers/${name}`;
    imageCount += 1;
  }
  pinCount += pins.length;
  await writeFile(path.join(out, 'maps', `${old.id}.json`), JSON.stringify(entry, null, 2) + '\n');
}

const previous = `${target}.previous-${process.pid}`;
const hadPrevious = await rename(target, previous).then(
  () => true,
  (error) => {
    if (error.code === 'ENOENT') return false;
    throw error;
  },
);
await rename(out, target);
if (hadPrevious) await rm(previous, { recursive: true });

console.log(
  `Imported ${books.length} books, ${mapFiles.length} maps, ${pinCount} pins and ${imageCount} cover images into ${path.relative(process.cwd(), target) || '.'}`,
);
