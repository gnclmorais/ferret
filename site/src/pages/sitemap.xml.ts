import type { APIRoute } from 'astro';
import { absoluteUrl, loadContent } from '../lib/site';

export const GET: APIRoute = async () => {
  const { books, maps } = await loadContent();
  const paths = [
    '/',
    '/maps',
    '/about',
    '/legal/privacy',
    '/legal/terms',
    ...books.map((b) => `/books/${b.id}`),
    ...maps.map((m) => `/maps/${m.id}`),
  ];
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((p) => `  <url><loc>${absoluteUrl(p)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
