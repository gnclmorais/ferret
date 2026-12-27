// Map page behaviour, ported from the Rails app's read-only Vue code
// (map.vue, places-list.vue, places-list-item.vue and MapInfoCard.js).
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';

type Pin = { name: string; address: string; lat: number; lng: number };

const MAX_FIT_ZOOM = 15;
const HIGHLIGHT_MS = 3000;
const LOCATION_REUSE_MS = 5000;

export function initMapPage(): void {
  const dataEl = document.getElementById('map-data');
  const canvas = document.querySelector<HTMLElement>('[data-map-canvas]');
  if (!dataEl || !canvas) return;

  const pins: Pin[] = JSON.parse(dataEl.textContent || '[]');
  const items = Array.from(document.querySelectorAll<HTMLLIElement>('.places-list .item'));

  initTagFilter(items);

  const key = import.meta.env.PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) {
    showMapMessage('The map isn’t available: no Google Maps API key is set for this build.');
    return;
  }

  setOptions({ key, v: 'weekly' });
  renderMap(canvas, pins, items).catch((error) => {
    console.error('Google Maps failed to load', error);
    showMapMessage('The map couldn’t be loaded. Please try again later.');
  });
}

async function renderMap(canvas: HTMLElement, pins: Pin[], items: HTMLLIElement[]): Promise<void> {
  const [{ Map, InfoWindow, Circle }, { Marker }, { LatLngBounds }] = await Promise.all([
    importLibrary('maps'),
    importLibrary('marker'),
    importLibrary('core'),
  ]);

  const map = new Map(canvas, {
    center: { lat: 0, lng: 0 },
    zoom: 2,
    mapTypeControl: true,
    mapTypeControlOptions: {
      style: google.maps.MapTypeControlStyle.HORIZONTAL_BAR,
      position: google.maps.ControlPosition.BOTTOM_CENTER,
    },
    fullscreenControl: false,
  });

  let openCard: google.maps.InfoWindow | undefined;

  // google.maps.Marker is deprecated but still supported. The newer
  // AdvancedMarkerElement needs a Map ID from Google Cloud, so it's a follow-up.
  const markers = pins.map((pin, index) => {
    const marker = new Marker({
      map,
      position: { lat: pin.lat, lng: pin.lng },
      animation: google.maps.Animation.DROP,
      label: { text: String(index + 1), color: 'white' },
      zIndex: index + 101,
      title: pin.name,
      optimized: false,
    });

    marker.addListener('click', () => {
      focusListItem(items, index);
      openCard?.close();
      openCard = new InfoWindow({ content: infoCard(pin) });
      openCard.open({ map, anchor: marker });
    });

    return marker;
  });

  let liftTimer: number | undefined;
  const liftZoomCap = () => map.setOptions({ maxZoom: null });
  const fitAll = () => {
    if (markers.length === 0) return;
    const bounds = new LatLngBounds();
    markers.forEach((m) => bounds.extend(m.getPosition()!));
    // Cap the zoom while fitting, then give people full control again.
    map.setOptions({ maxZoom: MAX_FIT_ZOOM });
    map.fitBounds(bounds);
    google.maps.event.addListenerOnce(map, 'idle', liftZoomCap);
    // Resetting a map that's already fitted doesn't move it, so 'idle' never fires.
    window.clearTimeout(liftTimer);
    if (map.getBounds()) liftTimer = window.setTimeout(liftZoomCap, 1000);
  };

  fitAll();
  document.querySelector('[data-reset-zoom]')?.addEventListener('click', fitAll);

  items.forEach((item, index) => {
    item.addEventListener('click', () => map.panTo({ lat: pins[index].lat, lng: pins[index].lng }));
  });

  initWhereAmI(map, Marker, Circle);
}

function infoCard(pin: Pin): HTMLElement {
  const card = el('div', 'card');
  const content = el('div', 'card-content');
  const media = el('div', 'media');
  const mediaContent = el('div', 'media-content');
  const title = el('p', 'title is-4');
  title.textContent = pin.name;
  const address = el('div', 'content');
  address.textContent = pin.address;
  mediaContent.append(title);
  media.append(mediaContent);
  content.append(media, address);
  card.append(content);
  return card;
}

function focusListItem(items: HTMLLIElement[], index: number): void {
  const item = items[index];
  items.forEach((other) => other.classList.remove('focus'));
  if (!item || item.hidden) return;
  // Restart the highlight animation if the same item is clicked again.
  void item.offsetWidth;
  item.classList.add('focus');
  // Scroll only the list: scrollIntoView would move the whole page too.
  const panel = document.getElementById('places-panel');
  if (panel) {
    const offset = item.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    const centred = panel.scrollTop + offset - (panel.clientHeight - item.offsetHeight) / 2;
    panel.scrollTo({ top: centred, behavior: 'smooth' });
  }
  window.setTimeout(() => item.classList.remove('focus'), HIGHLIGHT_MS);
}

// Tag filters affect the list only, as on the old site.
function initTagFilter(items: HTMLLIElement[]): void {
  const message = document.querySelector<HTMLElement>('[data-filter-message]');
  const nameEl = document.querySelector<HTMLElement>('[data-filter-name]');
  const clear = document.querySelector<HTMLButtonElement>('[data-clear-filter]');
  if (!message || !nameEl || !clear) return;

  const apply = (tag: string | null) => {
    let visible = 0;
    items.forEach((item) => {
      const tags: string[] = JSON.parse(item.dataset.tags || '[]');
      const show = tag === null || tags.includes(tag);
      item.hidden = !show;
      item.classList.toggle('even', show && visible % 2 !== 0);
      if (show) visible += 1;
    });
    message.hidden = tag === null;
    nameEl.textContent = tag ?? '';
  };

  document.querySelectorAll<HTMLButtonElement>('[data-tag]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      apply(button.dataset.tag ?? null);
    });
  });
  clear.addEventListener('click', () => apply(null));
}

function initWhereAmI(
  map: google.maps.Map,
  Marker: typeof google.maps.Marker,
  Circle: typeof google.maps.Circle,
): void {
  const button = document.querySelector<HTMLButtonElement>('[data-where-am-i]');
  if (!button) return;

  let last: { position: google.maps.LatLngLiteral; accuracy: number; at: number } | undefined;
  let dot: google.maps.Marker | undefined;
  let halo: google.maps.Circle | undefined;

  const show = (position: google.maps.LatLngLiteral, accuracy: number) => {
    dot ??= new Marker({
      map,
      clickable: false,
      zIndex: 2000,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 8,
        fillColor: '#1a73e8',
        fillOpacity: 1,
        strokeColor: 'white',
        strokeWeight: 2,
      },
    });
    halo ??= new Circle({
      map,
      clickable: false,
      fillColor: '#1a73e8',
      fillOpacity: 0.15,
      strokeColor: '#1a73e8',
      strokeOpacity: 0.4,
      strokeWeight: 1,
    });
    dot.setPosition(position);
    halo.setCenter(position);
    halo.setRadius(accuracy);
    map.setCenter(position);
    const bounds = halo.getBounds();
    if (bounds) map.fitBounds(bounds);
  };

  button.addEventListener('click', () => {
    if (!navigator.geolocation) {
      toast('Sorry, your browser doesn’t support that feature');
      return;
    }
    if (last) {
      show(last.position, last.accuracy);
      if (Date.now() - last.at < LOCATION_REUSE_MS) return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        last = {
          position: { lat: coords.latitude, lng: coords.longitude },
          accuracy: coords.accuracy,
          at: Date.now(),
        };
        show(last.position, last.accuracy);
      },
      () => toast('Your location isn’t available. Check that this site may use it.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

function showMapMessage(text: string): void {
  const message = document.querySelector<HTMLElement>('[data-map-message]');
  if (message) {
    message.textContent = text;
    message.hidden = false;
  }
  document
    .querySelectorAll<HTMLElement>('[data-reset-zoom], [data-where-am-i]')
    .forEach((button) => (button.hidden = true));
}

let toastTimer: number | undefined;
function toast(text: string): void {
  const box = document.querySelector<HTMLElement>('[data-map-toast]');
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (box.hidden = true), 4000);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
