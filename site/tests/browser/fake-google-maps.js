// Stands in for the Google Maps script. It has only what map-page.ts uses, draws
// markers and info cards as plain HTML, and records what the map was asked to do.
(() => {
  const calls = (window.mapCalls = []);
  const record = (name, value) => calls.push({ name, value });

  class LatLngBounds {
    points = [];
    extend(point) {
      this.points.push(point);
      return this;
    }
  }

  class Map {
    listeners = [];
    constructor(element, options) {
      this.element = element;
      this.maxZoom = options.maxZoom ?? null;
    }
    setOptions(options) {
      if ('maxZoom' in options) this.maxZoom = options.maxZoom;
      window.mapMaxZoom = this.maxZoom;
    }
    fitBounds(bounds) {
      record('fitBounds', { points: [...bounds.points], maxZoom: this.maxZoom });
      // Like the real map: 'idle' only fires if the view changes.
      const view = JSON.stringify(bounds.points);
      if (view === this.view) return;
      this.view = view;
      // Also like the real map: there are no bounds until it has first been drawn.
      setTimeout(() => {
        this.bounds = bounds;
        this.listeners.splice(0).forEach((listener) => listener());
      });
    }
    getBounds() {
      return this.bounds;
    }
    panTo(position) {
      record('panTo', position);
    }
    setCenter(position) {
      record('setCenter', position);
    }
  }

  class Marker {
    constructor(options) {
      this.position = options.position;
      if (!options.title) return;
      record('marker', options.position);
      this.button = document.createElement('button');
      this.button.title = options.title;
      this.button.textContent = options.label.text;
      this.button.dataset.marker = '';
      options.map.element.append(this.button);
    }
    addListener(event, listener) {
      this.button.addEventListener(event, listener);
    }
    getPosition() {
      return this.position;
    }
    setPosition(position) {
      this.position = position;
      record('locationDot', position);
    }
  }

  class InfoWindow {
    constructor({ content }) {
      this.box = document.createElement('div');
      this.box.dataset.infoCard = '';
      this.box.append(content);
    }
    open({ map }) {
      map.element.append(this.box);
    }
    close() {
      this.box.remove();
    }
  }

  class Circle {
    setCenter(center) {
      this.center = center;
    }
    setRadius(radius) {
      record('accuracy', radius);
    }
    getBounds() {
      return new LatLngBounds().extend(this.center);
    }
  }

  const libraries = { maps: { Map, InfoWindow, Circle }, marker: { Marker }, core: { LatLngBounds } };
  const { maps } = window.google;
  Object.assign(maps, {
    MapTypeControlStyle: {},
    ControlPosition: {},
    Animation: {},
    SymbolPath: {},
    event: { addListenerOnce: (map, _event, listener) => map.listeners.push(listener) },
    importLibrary: async (name) => libraries[name],
  });
  maps.__ib__();
})();
