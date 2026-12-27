import { defineConfig, devices } from '@playwright/test';

const port = 4399;

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  // The installed Chrome, so there's no browser to download.
  use: { ...devices['Desktop Chrome'], channel: 'chrome', baseURL: `http://localhost:${port}` },
  webServer: {
    // --ignore-lock keeps it in the foreground, even when an AI agent runs the tests.
    command: `astro build --outDir .test-dist && astro preview --outDir .test-dist --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    // Always the made-up content. The tests replace Google Maps, so the key is never used.
    env: { CONTENT_DIR: 'fixtures/content', BASE_PATH: '/', PUBLIC_GOOGLE_MAPS_API_KEY: 'test-key' },
  },
});
