import { msg } from './i18n.mjs';
import { hasCoordinates } from './places.mjs';

// The map view draws the places of the current view on an OpenStreetMap map. MapLibre GL draws it and OpenFreeMap
// serves the map pictures, both free of charge and without an account. Nothing is fetched before the person agrees.
// The extension ships MapLibre in vendor/maplibre-gl/. The single HTML file fetches the same pinned version from
// jsDelivr instead, and the browser runs it only if it matches these hashes, so a changed file is refused.
export const mapLibraryVersion = '6.22.0';
export const mapLibraryCdn = `https://cdn.jsdelivr.net/npm/maplibre-gl@${mapLibraryVersion}/dist/`;
export const mapLibraryFiles = {
  script: ['maplibre-gl.mjs', 'sha384-b/+WndgAfRx18rL8sxDgBQxaX8wwW5DoPPgbnWVjMsnTEEEIQYduyRhrDkAJRZmj'],
  worker: ['maplibre-gl-worker.mjs', 'sha384-Tn2t8J83he9JYuGmgZ+EfG2zKMMSR4G0aeEly77McqDiUiAlhUKOBvJM0lGKy7bj'],
  style: ['maplibre-gl.css', 'sha384-JF+nm1xJ1Wse+O5mj+7zpKoPWmNhYx6UJf/zX+dqkO6GfbdjW/xnduVFSSPStPdA'],
};
export const mapStyleUrl = 'https://tiles.openfreemap.org/styles/positron';
// Requests that leave the page send no cookies and no address of the page.
const quietRequest = { credentials: 'omit', referrerPolicy: 'no-referrer' };
// Tests stand in for the browser's module loader and network here.
export const mapRuntime = { importModule: url => import(url), fetchFile: (url, options) => fetch(url, options) };

const pinColor = '#266747';
// Above this zoom every place has its own pin.
const clusterMaxZoom = 14;
const emptyCollection = { type: 'FeatureCollection', features: [] };
// MapLibre draws the whole world in a 512 pixel square at zoom 0.
const worldSize = 512;

// The lowest zoom at which one copy of the world fills the map's width. Below it a wide window shows the same
// continents twice side by side, so the map never zooms out further than this.
export function worldZoom(width) {
  return Math.max(0, Math.log2(Math.max(width, 1) / worldSize));
}

// The part of the world the map shows, as a box for "Bu alanda ara". West is brought into -180…180 and east follows
// it, so a box across the 180th meridian has an east beyond 180. A map that shows the whole world gives no box.
export function mapArea(bounds) {
  const west = bounds.getWest();
  const east = bounds.getEast();
  if (east - west >= 360) return null;
  const shift = Math.floor((west + 180) / 360) * 360;
  const round = value => Math.round(value * 1e4) / 1e4;
  return { west: round(west - shift), south: round(bounds.getSouth()), east: round(east - shift), north: round(bounds.getNorth()) };
}

export function inMapArea(place, area) {
  if (!hasCoordinates(place) || place.latitude < area.south || place.latitude > area.north) return false;
  return (place.longitude < area.west ? place.longitude + 360 : place.longitude) <= area.east;
}

// The box as it is written in the page's address, and read back from it. A damaged one is no box.
export const areaText = area => [area.west, area.south, area.east, area.north].join(',');
export function areaValue(text) {
  const values = String(text).split(',').map(Number);
  if (values.length !== 4 || values.some(value => !Number.isFinite(value))) return null;
  const [west, south, east, north] = values;
  if (west < -180 || west >= 180 || east <= west || east - west >= 360 || south < -90 || north > 90 || north <= south) return null;
  return { west, south, east, north };
}

// The places that have a position, as map points, and how many have none.
export function mapPoints(places, iconFor) {
  const features = [];
  for (const place of places) {
    if (!hasCoordinates(place)) continue;
    const properties = { id: place.id };
    const emoji = place.category && iconFor?.(place.category);
    if (emoji) properties.icon = 'vault:' + emoji;
    features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [place.longitude, place.latitude] },
      properties });
  }
  return { type: 'FeatureCollection', features, missing: places.length - features.length };
}

// The smallest box around the points. Points on both sides of the 180th meridian get a box across it, so a trip to
// Fiji does not stretch the map around the whole world.
export function mapBounds(points) {
  if (!points.features.length) return null;
  const longitudes = [...new Set(points.features.map(feature => feature.geometry.coordinates[0]))].sort((left, right) => left - right);
  const latitudes = points.features.map(feature => feature.geometry.coordinates[1]);
  let west = longitudes[0];
  let east = longitudes.at(-1);
  let widestGap = 360 - (east - west);
  for (let index = 1; index < longitudes.length; index += 1) {
    const gap = longitudes[index] - longitudes[index - 1];
    if (gap > widestGap) {
      widestGap = gap;
      west = longitudes[index];
      east = longitudes[index - 1] + 360;
    }
  }
  return [[west, Math.min(...latitudes)], [east, Math.max(...latitudes)]];
}

async function fetchChecked(file, integrity) {
  const response = await mapRuntime.fetchFile(`${mapLibraryCdn}${file}`, { integrity, ...quietRequest });
  if (!response.ok) throw new Error(`${file} could not be fetched (${response.status}).`);
  return response.text();
}

// Loads MapLibre and its style sheet. `base` is the address of the folder that holds the files when they come with
// the page; without it they are fetched from the CDN and run from memory.
export async function loadMapLibrary(base) {
  const [script, worker, style] = Object.values(mapLibraryFiles);
  if (base) {
    const library = await mapRuntime.importModule(new URL(script[0], base).href);
    library.setWorkerUrl(new URL(worker[0], base).href);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(style[0], base).href;
    document.head.append(link);
    return library;
  }
  const [scriptText, workerText, styleText] = await Promise.all([script, worker, style].map(([file, integrity]) => fetchChecked(file, integrity)));
  const moduleUrl = text => URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  const library = await mapRuntime.importModule(moduleUrl(scriptText));
  library.setWorkerUrl(moduleUrl(workerText));
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styleText);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return library;
}

// MapLibre's own buttons and labels, in Turkish.
const mapLocale = {
  'AttributionControl.ToggleAttribution': msg('Harita kaynaklarını göster'), 'AttributionControl.MapFeedback': msg('Harita hakkında geri bildirim'),
  'Map.Title': msg('Harita'), 'NavigationControl.ZoomIn': msg('Yakınlaştır'), 'NavigationControl.ZoomOut': msg('Uzaklaştır'), 'Popup.Close': msg('Kartı kapat'),
};

// The cluster numbers use a font the map style already lists, because the map can only draw fonts its server has.
function labelFont(style) {
  const font = style.layers?.find(layer => Array.isArray(layer.layout?.['text-font']))?.layout['text-font'];
  return font || ['Noto Sans Regular'];
}

// Opens the map in `container` and returns a view that `show` keeps in step with the list. `describe` builds the
// card for the places under a click: one place, or several that share a spot. `moved` hears the area the map shows
// each time the person moves it.
export async function openPlaceMap(library, container, describe, moved) {
  const response = await mapRuntime.fetchFile(mapStyleUrl, quietRequest);
  if (!response.ok) throw new Error(`The map style could not be fetched (${response.status}).`);
  const style = await response.json();
  const map = new library.Map({
    container, style, center: [10, 30], zoom: 1.4, minZoom: worldZoom(container.clientWidth), locale: mapLocale,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0,
  });
  // A wider window needs a closer lowest zoom, so the limit follows the map's box.
  map.on('resize', () => map.setMinZoom(worldZoom(map.getContainer().clientWidth)));
  // Only a move the person made counts; the map fitting itself to new places carries no original event.
  map.on('moveend', event => { if (event.originalEvent) moved(mapArea(map.getBounds())); });
  map.addControl(new library.NavigationControl({ showCompass: false }), 'top-right');
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  let ready = false;
  let points = emptyCollection;
  let shownIds = '';
  let keepView = false;
  let popup = null;

  const closePopup = () => {
    popup?.remove();
    popup = null;
  };
  // Local emoji sprites sit over the circle hit targets. No font service sees categories.
  const sprites = new Set();
  const draw = () => {
    for (const { properties: { icon } } of points.features) {
      if (!icon || sprites.has(icon) || typeof OffscreenCanvas === 'undefined') continue;
      const ctx = new OffscreenCanvas(68, 68).getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(34, 34, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '40px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pinColor;
      ctx.fillText(icon.slice(6), 34, 35, 46);
      map.addImage(icon, ctx.getImageData(0, 0, 68, 68), { pixelRatio: 2 });
      sprites.add(icon);
    }
    map.getSource('places').setData(points);
    const ids = points.features.map(feature => feature.properties.id).join('\n');
    if (ids === shownIds) return;
    // A new set of places, as after a search or filter, closes the open card and brings all of them into sight.
    shownIds = ids;
    closePopup();
    // Places narrowed to the area on screen stay where they are; moving the map there was the person's choice.
    if (keepView) return;
    const bounds = mapBounds(points);
    if (bounds) map.fitBounds(bounds, { padding: 48, maxZoom: clusterMaxZoom, duration: 0 });
  };
  map.on('load', () => {
    map.addSource('places', { type: 'geojson', data: emptyCollection, cluster: true, clusterRadius: 44, clusterMaxZoom });
    map.addLayer({ id: 'place-clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'], paint: {
      'circle-color': pinColor, 'circle-opacity': 0.88, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2,
      'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 100, 24, 1000, 30],
    } });
    map.addLayer({ id: 'place-cluster-count', type: 'symbol', source: 'places', filter: ['has', 'point_count'], layout: {
      'text-field': ['get', 'point_count_abbreviated'], 'text-font': labelFont(style), 'text-size': 12, 'text-allow-overlap': true,
    }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'place-points', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': pinColor, 'circle-radius': ['case', ['has', 'icon'], 17, 7], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2,
    } });
    map.addLayer({ id: 'place-emoji', type: 'symbol', source: 'places', filter: ['has', 'icon'], layout: {
      'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    } });
    ready = true;
    draw();
  });
  const openCard = (features, coordinates) => {
    closePopup();
    popup = new library.Popup({ maxWidth: '300px', offset: 12 })
      .setLngLat(coordinates).setDOMContent(describe([...new Set(features.map(feature => feature.properties.id))])).addTo(map);
  };
  // A group opens into its places. Places at one spot never part however far the map zooms in, so such a group
  // lists them in a card instead.
  map.on('click', 'place-clusters', async event => {
    const [cluster] = event.features;
    const source = map.getSource('places');
    try {
      const zoom = await source.getClusterExpansionZoom(cluster.properties.cluster_id);
      if (zoom <= clusterMaxZoom) map.easeTo({ center: cluster.geometry.coordinates, zoom });
      else openCard(await source.getClusterLeaves(cluster.properties.cluster_id, Infinity, 0), cluster.geometry.coordinates);
    } catch {
      // The places changed while the map was working this out, so this group no longer exists.
    }
  });
  // Places saved close together can lie on top of each other, so the card lists every place under the click.
  map.on('click', 'place-points', event => openCard(event.features, event.features[0].geometry.coordinates));
  for (const layer of ['place-clusters', 'place-points']) {
    map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
  }
  return {
    show(next, keep = false) {
      points = next;
      keepView = keep;
      if (ready) draw();
    },
    // The map measures its box again after it was hidden behind the list.
    resize() { map.resize(); },
    remove() { map.remove(); },
  };
}
