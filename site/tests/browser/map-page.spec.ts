import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

type Pin = { name: string; address: string; lat: number; lng: number; tags: string[] };
type MapCall = { name: string; value: unknown };

const GOOGLE_MAPS = 'https://maps.googleapis.com/**';
const { pins }: { pins: Pin[] } = JSON.parse(readFileSync('fixtures/content/maps/6.json', 'utf8'));

const positions = pins.map(({ lat, lng }) => ({ lat, lng }));
const fitsAllPlaces = { points: positions, maxZoom: 15 };

const mapCalls = (page: Page, name: string) =>
  page.evaluate(
    (wanted) => (window as unknown as { mapCalls: MapCall[] }).mapCalls.filter((c) => c.name === wanted).map((c) => c.value),
    name,
  );
const maxZoom = (page: Page) => page.evaluate(() => (window as unknown as { mapMaxZoom: number | null }).mapMaxZoom);
const places = (page: Page) => page.locator('.places-list .item');
const markers = (page: Page) => page.locator('[data-marker]');

test.beforeEach(async ({ page }) => {
  await page.route(GOOGLE_MAPS, (route) =>
    route.fulfill({ contentType: 'text/javascript', path: 'tests/browser/fake-google-maps.js' }),
  );
});

test('shows a numbered marker for each place and fits them all', async ({ page }) => {
  await page.goto('/maps/6');
  await expect(markers(page)).toHaveText(pins.map((_, index) => String(index + 1)));
  await expect(places(page)).toHaveCount(pins.length);
  expect(await mapCalls(page, 'marker')).toEqual(positions);
  expect(await mapCalls(page, 'fitBounds')).toEqual([fitsAllPlaces]);
});

test('clicking a marker opens its card and highlights it in the list', async ({ page }) => {
  await page.goto('/maps/6');
  const card = page.locator('[data-info-card]');

  await markers(page).nth(6).click();
  await expect(card).toContainText(pins[6].name);
  await expect(card).toContainText(pins[6].address);
  await expect(places(page).nth(6)).toHaveClass(/\bfocus\b/);
  await expect(places(page).nth(6)).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await markers(page).nth(0).click();
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(pins[0].name);
  // Quicker than the 3 seconds after which the highlight goes away by itself.
  await expect(places(page).nth(6)).not.toHaveClass(/\bfocus\b/, { timeout: 1000 });
});

test('clicking a place in the list moves the map to it', async ({ page }) => {
  await page.goto('/maps/6');
  await expect(markers(page)).toHaveCount(pins.length);
  await places(page).nth(2).getByText(pins[2].name).click();
  expect(await mapCalls(page, 'panTo')).toEqual([{ lat: pins[2].lat, lng: pins[2].lng }]);
});

test('tags filter the list, and the filter can be cleared', async ({ page }) => {
  await page.goto('/maps/6');
  await expect(markers(page)).toHaveCount(pins.length);
  const tag = 'sample-tag-b';
  const matching = pins.filter((pin) => pin.tags.includes(tag));
  const message = page.locator('[data-filter-message]');
  const visible = places(page).filter({ visible: true });

  await expect(message).toBeHidden();
  await page.getByRole('button', { name: tag }).first().click();
  await expect(message).toContainText(`Filtered by ${tag}`);
  await expect(visible).toHaveCount(matching.length);
  for (const [index, pin] of matching.entries()) await expect(visible.nth(index)).toContainText(pin.name);
  // The tag is inside a list item, but choosing it shouldn't move the map.
  expect(await mapCalls(page, 'panTo')).toEqual([]);

  await page.getByRole('button', { name: 'Clear filter' }).click();
  await expect(visible).toHaveCount(pins.length);
  await expect(message).toBeHidden();
});

test('"Reset zoom" fits all the places and leaves zooming in possible', async ({ page }) => {
  await page.goto('/maps/6');
  await expect(markers(page)).toHaveCount(pins.length);
  await expect.poll(() => maxZoom(page)).toBeNull();

  await page.getByRole('button', { name: 'Reset zoom' }).click();
  expect(await mapCalls(page, 'fitBounds')).toEqual([fitsAllPlaces, fitsAllPlaces]);
  await expect.poll(() => maxZoom(page)).toBeNull();
});

test('"Where am I?" shows the visitor on the map', async ({ page, context }) => {
  const latitude = 40.7;
  const longitude = -74;
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude, longitude, accuracy: 25 });
  await page.goto('/maps/6');
  await expect(markers(page)).toHaveCount(pins.length);

  await page.getByRole('button', { name: 'Where am I?' }).click();
  await expect.poll(() => mapCalls(page, 'locationDot')).toEqual([{ lat: latitude, lng: longitude }]);
  expect(await mapCalls(page, 'accuracy')).toEqual([25]);
  expect(await mapCalls(page, 'setCenter')).toEqual([{ lat: latitude, lng: longitude }]);
  // It also zooms to the accuracy circle, after the first fit to all the places.
  const fits = (await mapCalls(page, 'fitBounds')) as { points: unknown }[];
  expect(fits.map((fit) => fit.points)).toEqual([positions, [{ lat: latitude, lng: longitude }]]);
});

test('"Where am I?" explains when the location is blocked', async ({ page, context }) => {
  await context.clearPermissions();
  await page.goto('/maps/6');
  await expect(markers(page)).toHaveCount(pins.length);
  await page.getByRole('button', { name: 'Where am I?' }).click();
  await expect(page.getByRole('status')).toContainText('Your location isn’t available');
});

test('explains when Google Maps can’t load, and keeps the list working', async ({ page }) => {
  await page.route(GOOGLE_MAPS, (route) => route.abort());
  await page.goto('/maps/6');
  await expect(page.locator('[data-map-message]')).toContainText('The map couldn’t be loaded');
  await expect(page.getByRole('button', { name: 'Reset zoom' })).toBeHidden();
  await page.getByRole('button', { name: 'sample-tag-b' }).first().click();
  await expect(page.locator('[data-filter-message]')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('shows the map without the list', async ({ page }) => {
    await page.goto('/maps/6');
    await expect(markers(page).first()).toBeVisible();
    await expect(page.locator('#places-panel')).toBeHidden();
    await markers(page).nth(1).click();
    await expect(page.locator('[data-info-card]')).toContainText(pins[1].name);
  });
});
