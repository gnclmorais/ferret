import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Content lives outside src/ so the build can use either the committed test
// data (the default) or a local import of the real site (CONTENT_DIR=.local-content).
const contentDir = process.env.CONTENT_DIR || 'fixtures/content';

const nonEmpty = z.string().trim().min(1);
const numericId = z.string().regex(/^\d+$/, 'IDs are the numbers used in the old /books/N and /maps/N URLs');

// Astro would only warn about these and leave the book out.
function parseBooks(text: string): Record<string, unknown>[] {
  const entries = JSON.parse(text);
  if (!Array.isArray(entries)) throw new Error('books.json must be a list of books');
  const seen = new Set<string>();
  entries.forEach((book, index) => {
    if (typeof book?.id !== 'string') throw new Error(`Book number ${index + 1} in books.json has no "id" in quotes`);
    if (seen.has(book.id)) throw new Error(`Two books in books.json have the id "${book.id}"`);
    seen.add(book.id);
  });
  return entries;
}

// When this throws, Astro hides the reason and loads no books, so print it here.
// loadContent() then stops the build.
function booksParser(text: string): Record<string, unknown>[] {
  try {
    return parseBooks(text);
  } catch (error) {
    console.error(`books.json: ${error instanceof Error ? error.message : error}`);
    throw error;
  }
}

const books = defineCollection({
  loader: file(`${contentDir}/books.json`, { parser: booksParser }),
  schema: ({ image }) =>
    z.object({
      id: numericId,
      name: nonEmpty,
      cover: image().optional(),
      // Map IDs, in the order the book page lists them.
      maps: z.array(numericId),
    }),
});

const pin = z.object({
  name: nonEmpty,
  address: nonEmpty,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  googlePlaceId: nonEmpty,
  tags: z.array(nonEmpty),
});

const maps = defineCollection({
  loader: glob({ pattern: '*.json', base: `${contentDir}/maps` }),
  schema: ({ image }) =>
    z.object({
      name: nonEmpty,
      description: z.string(),
      cover: image().optional(),
      // In display order: a pin's number on the map is its position here.
      pins: z.array(pin),
    }),
});

export const collections = { books, maps };
