// Mistakes in the content must stop the build, so a broken site is never published.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const astro = path.join(root, 'node_modules', 'astro', 'bin', 'astro.mjs');

async function buildWith(change) {
  const temp = await mkdtemp(path.join(tmpdir(), 'maps-content-'));
  const content = path.join(temp, 'content');
  try {
    await cp(path.join(root, 'fixtures', 'content'), content, { recursive: true });
    await change({
      write: (file, text) => writeFile(path.join(content, file), text),
      edit: async (file, update) => {
        const data = JSON.parse(await readFile(path.join(content, file), 'utf8'));
        update(data);
        await writeFile(path.join(content, file), JSON.stringify(data));
      },
    });
    return await new Promise((resolve) => {
      execFile(
        process.execPath,
        [astro, 'build', '--outDir', path.join(temp, 'dist')],
        { cwd: root, env: { ...process.env, CONTENT_DIR: content, NO_COLOR: '1' } },
        (error, stdout, stderr) => resolve({ failed: Boolean(error), output: stdout + stderr }),
      );
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

const cases = [
  ['books.json is not valid JSON', ({ write }) => write('books.json', '[{ "id": "1", }'), /books\.json: .*JSON/],
  ['two books have the same id', ({ edit }) => edit('books.json', (books) => (books[1].id = '1')), /Two books in books\.json have the id "1"/],
  ['a book has no id', ({ edit }) => edit('books.json', (books) => delete books[1].id), /Book number 2 in books\.json has no "id"/],
  ['a book lists a map that does not exist', ({ edit }) => edit('books.json', (books) => books[0].maps.push('99')), /Book 1 lists map 99, which doesn't exist/],
  ['a map is in two books', ({ edit }) => edit('books.json', (books) => books[1].maps.push('6')), /Map 6 is listed in more than one book/],
  ['there is a stray file in the maps folder', ({ write }) => write('maps/6-copy.json', '{"name":"Copy","description":"","pins":[]}'), /Unexpected file in the maps folder: "6-copy"/],
  ['a map is not valid JSON', ({ write }) => write('maps/7.json', '{ "name": '), /7\.json|map 7/i],
  ['a pin has an impossible latitude', ({ edit }) => edit('maps/6.json', (map) => (map.pins[0].lat = 200)), /lat/],
];

test('the unchanged test content builds', async () => {
  const { failed, output } = await buildWith(() => {});
  assert.equal(failed, false, output);
});

for (const [name, change, message] of cases) {
  test(`the build stops when ${name}`, async () => {
    const { failed, output } = await buildWith(change);
    assert.equal(failed, true, `the build passed:\n${output}`);
    assert.match(output, message);
  });
}
