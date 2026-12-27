// @ts-check
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// SITE_URL and BASE_PATH let the same build run on the custom domain (the
// default) or as a GitHub Pages project site, e.g. BASE_PATH=/ferret.
const site = process.env.SITE_URL || 'https://maps.marionmiclet.com';
const base = process.env.BASE_PATH || '/';

// GitHub Pages serves maps/6.html at /maps/6 but not at /maps/6/, which worked
// on the old site. Copy each page to maps/6/index.html so both do.
/** @type {import('astro').AstroIntegration} */
const trailingSlashCopies = {
  name: 'trailing-slash-copies',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const root = fileURLToPath(dir);
      for (const file of await readdir(root, { recursive: true })) {
        if (!file.endsWith('.html') || path.basename(file) === 'index.html' || file === '404.html') continue;
        const folder = path.join(root, file.slice(0, -'.html'.length));
        await mkdir(folder, { recursive: true });
        await copyFile(path.join(root, file), path.join(folder, 'index.html'));
      }
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site,
  base,
  integrations: [trailingSlashCopies],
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
