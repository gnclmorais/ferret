#!/usr/bin/env node
// Writes made-up test content to fixtures/content, so the site builds and can be
// developed without the real data. Run with: npm run fixtures
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'content');

// A plain-colour PNG, built by hand so no image tools are needed.
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const cities = {
  ny: { lat: 40.73, lng: -73.99 },
  ldn: { lat: 51.51, lng: -0.12 },
};

function pins(city, count, seed) {
  const { lat, lng } = cities[city];
  const tags = ['sample-tag-a', 'sample-tag-b', 'sample-tag-c'];
  return Array.from({ length: count }, (_, i) => ({
    name: `Sample place ${i + 1}`,
    address: `${10 + i} Example Street, Test City`,
    lat: Number((lat + Math.sin(seed + i) * 0.03).toFixed(6)),
    lng: Number((lng + Math.cos(seed + i) * 0.04).toFixed(6)),
    googlePlaceId: `fixture-${city}-${seed}-${i + 1}`,
    tags: tags.filter((_, t) => (i + t) % 2 === 0),
  }));
}

const books = [
  { id: '1', name: 'Sample Book One', cover: './covers/book-1.png', maps: ['6', '7'] },
  { id: '2', name: 'Sample Book Two', cover: './covers/book-2.png', maps: ['18'] },
];

const maps = {
  6: { name: '1. Sample map with a cover', description: 'Made-up test data', cover: '../covers/map-6.png', pins: pins('ny', 8, 1) },
  7: { name: '2. Sample map without a cover', description: 'Made-up test data <with> “special” characters & ampersands', pins: pins('ny', 5, 7) },
  18: { name: '1. Sample map in another city', description: '', cover: '../covers/map-18.png', pins: pins('ldn', 6, 3) },
};

await rm(root, { recursive: true, force: true });
await mkdir(path.join(root, 'maps'), { recursive: true });
await mkdir(path.join(root, 'covers'), { recursive: true });

await writeFile(path.join(root, 'covers', 'book-1.png'), png(600, 800, [87, 6, 140]));
await writeFile(path.join(root, 'covers', 'book-2.png'), png(600, 800, [76, 224, 210]));
await writeFile(path.join(root, 'covers', 'map-6.png'), png(900, 600, [135, 0, 88]));
await writeFile(path.join(root, 'covers', 'map-18.png'), png(900, 600, [40, 40, 90]));

await writeFile(path.join(root, 'books.json'), JSON.stringify(books, null, 2) + '\n');
for (const [id, map] of Object.entries(maps)) {
  await writeFile(path.join(root, 'maps', `${id}.json`), JSON.stringify(map, null, 2) + '\n');
}

console.log(`Wrote test content to ${path.relative(process.cwd(), root)}`);
