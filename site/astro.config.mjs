// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL and BASE_PATH let the same build run on the custom domain (the
// default) or as a GitHub Pages project site, e.g. BASE_PATH=/ferret.
const site = process.env.SITE_URL || 'https://maps.marionmiclet.com';
const base = process.env.BASE_PATH || '/';

// https://astro.build/config
export default defineConfig({
  site,
  base,
  // Keep the Rails URLs: /maps/6 is served from maps/6.html.
  // Astro 7's default drops line breaks between text and links, joining words.
  compressHTML: true,
  trailingSlash: 'never',
  build: { format: 'file' },
  vite: {
    css: {
      preprocessorOptions: {
        scss: {
          // Bulma 0.7.5 (kept to match the live site) predates Dart Sass modules.
          quietDeps: true,
          silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'slash-div', 'if-function'],
        },
      },
    },
  },
});
