import { mapRuntime } from '../../src/map-view.mjs';

// A stand-in for MapLibre that records what the archive asks of it, and lets a test fire the map's events.
export function fakeMapLibrary() {
  const library = { maps: [], workerUrl: '', fail: false };
  class FakeMap {
    constructor(options) {
      if (library.fail) throw new Error('test WebGL unavailable');
      Object.assign(this, { options, handlers: [], sources: new Map(), layers: [], controls: [], fits: [], eases: [], popups: [], rotation: [], resized: 0, removed: false });
      this.canvas = { style: {} };
      this.touchZoomRotate = { disableRotation: () => this.rotation.push('touch') };
      this.keyboard = { disableRotation: () => this.rotation.push('keyboard') };
      this.clusterZoom = async () => 10;
      this.clusterLeaves = async () => [];
      library.maps.push(this);
    }
    addControl(control, position) { this.controls.push({ control, position }); }
    on(type, layer, handler) { this.handlers.push(handler ? { type, layer, handler } : { type, layer: null, handler: layer }); }
    async fire(type, layer = null, event = {}) {
      for (const entry of this.handlers) if (entry.type === type && entry.layer === layer) await entry.handler(event);
    }
    addSource(id, options) {
      const map = this;
      this.sources.set(id, {
        options, data: options.data, setData(data) { this.data = data; },
        getClusterExpansionZoom: cluster => map.clusterZoom(cluster),
        getClusterLeaves: (cluster, limit, offset) => map.clusterLeaves(cluster, limit, offset),
      });
    }
    getSource(id) { return this.sources.get(id); }
    addLayer(layer) { this.layers.push(layer); }
    fitBounds(bounds, options) { this.fits.push({ bounds, options }); }
    easeTo(options) { this.eases.push(options); }
    getCanvas() { return this.canvas; }
    resize() { this.resized += 1; }
    setMinZoom(zoom) { this.minZoom = zoom; }
    getContainer() { return this.options.container; }
    getBounds() { return this.bounds; }
    remove() { this.removed = true; }
  }
  class Popup {
    constructor(options) { this.options = options; this.removed = false; }
    setLngLat(at) { this.at = at; return this; }
    setDOMContent(content) { this.content = content; return this; }
    addTo(map) {
      map.popups.push(this);
      map.options.container.append(this.content);
      return this;
    }
    remove() {
      this.removed = true;
      this.content.remove();
    }
  }
  class NavigationControl { constructor(options) { this.options = options; } }
  return Object.assign(library, { Map: FakeMap, Popup, NavigationControl, setWorkerUrl(url) { library.workerUrl = url; } });
}

// The box a map shows, in the shape MapLibre's LngLatBounds answers with.
export const fakeBounds = (west, south, east, north) => ({ getWest: () => west, getSouth: () => south, getEast: () => east, getNorth: () => north });

export const fakeStyle = { version: 8, sources: {}, layers: [{ id: 'water', type: 'fill' }, { id: 'labels', type: 'symbol', layout: { 'text-font': ['Test Sans'] } }] };

// Answers the map's requests: the map style and the CDN's files. `answers` replaces the answer for an address that
// contains its key; an Error there fails the request as a lost connection would.
export function fakeMapNetwork(answers = {}) {
  const requests = [];
  const fetchFile = async (url, options) => {
    requests.push({ url, options });
    const answer = Object.entries(answers).find(([part]) => url.includes(part))?.[1] ?? { body: url.endsWith('/positron') ? fakeStyle : `/* ${url} */` };
    if (answer instanceof Error) throw answer;
    return { ok: answer.ok ?? true, status: answer.status ?? 200, text: async () => answer.body, json: async () => answer.body };
  };
  return { requests, fetchFile };
}

// Swaps the map's module loader and network for the length of a test.
export function useMapRuntime(t, values) {
  const saved = { ...mapRuntime };
  Object.assign(mapRuntime, values);
  t.after(() => Object.assign(mapRuntime, saved));
}
