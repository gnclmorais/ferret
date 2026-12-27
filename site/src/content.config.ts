import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Content lives outside src/ so the build can use either the committed test
// data (the default) or a local import of the real site (CONTENT_DIR=.local-content).
const contentDir = process.env.CONTENT_DIR || 'fixtures/content';

const nonEmpty = z.string().trim().min(1);
const numericId = z.string().regex(/^\d+$/, 'IDs are the numbers used in the old /books/N and /maps/N URLs');

const books = defineCollection({
  loader: file(`${contentDir}/books.json`),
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
