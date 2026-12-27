import { getCollection, type CollectionEntry } from 'astro:content';

export const SITE = {
  name: 'Maps & Rec',
  defaultTitle: 'Binge Watching collection maps',
  description:
    'Welcome to the Binge Watching collection online platform, where you can browse the New York and London locations by chapters, series, and tags.',
  keywords: 'tv shows, tv series, new york, london',
  contactEmail: 'bingewatchingcollection@gmail.com',
  social: {
    facebook: 'https://facebook.com/bingewatchingcollection',
    instagram: 'https://instagram.com/marion_en_vo',
    twitter: 'https://twitter.com/marion_en_vo',
    newsletter: 'https://tinyletter.com/bingewatchingcollection',
  },
} as const;

/** Prefix a site path with the base path, e.g. "/maps/6" -> "/ferret/maps/6". */
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (path === '/') return base ? `${base}/` : '/';
  return `${base}${path}`;
}

/** Absolute URL, for metadata such as og:image and the sitemap. */
export function absoluteUrl(path: string): string {
  return new URL(url(path), import.meta.env.SITE).href;
}

export type Book = CollectionEntry<'books'>;
export type MapEntry = CollectionEntry<'maps'>;

const byNumericId = (a: { id: string }, b: { id: string }) => Number(a.id) - Number(b.id);

export async function loadContent() {
  const books = (await getCollection('books')).sort(byNumericId);
  const maps = (await getCollection('maps')).sort(byNumericId);
  // Astro only logs an error when books.json is invalid, which would publish an empty site.
  if (books.length === 0 || maps.length === 0) {
    throw new Error('No books or maps loaded. See any error logged above, and check that books.json is valid and that the maps folder has files.');
  }
  for (const map of maps) {
    // Every file in the maps folder becomes a public page, so catch stray copies.
    if (!/^\d+$/.test(map.id)) {
      throw new Error(`Unexpected file in the maps folder: "${map.id}". Map files are named like 6.json.`);
    }
  }
  const mapById = new Map(maps.map((m) => [m.id, m]));
  const bookByMapId = new Map<string, Book>();

  for (const book of books) {
    for (const mapId of book.data.maps) {
      if (!mapById.has(mapId)) {
        throw new Error(`Book ${book.id} lists map ${mapId}, which doesn't exist`);
      }
      if (bookByMapId.has(mapId)) {
        throw new Error(`Map ${mapId} is listed in more than one book`);
      }
      bookByMapId.set(mapId, book);
    }
  }

  return {
    books,
    maps,
    mapsOfBook: (book: Book) => book.data.maps.map((id) => mapById.get(id)!),
    bookOfMap: (map: MapEntry) => bookByMapId.get(map.id),
  };
}
