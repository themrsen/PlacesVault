import { googlePlaceKeys, hasCoordinates, newId, uniqueLabels } from './places.mjs';
import { qrcode } from '../vendor/qrcode-generator/qrcode.mjs';

const mapSearchBase = 'https://www.google.com/maps/search/?';
const directionsBase = 'https://www.google.com/maps/dir/?';

function stableMapId(place, prefix, pattern) {
  const ids = googlePlaceKeys(place).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length));
  return ids.length === 1 && pattern.test(ids[0]) ? ids[0] : '';
}

function planCoordinates(place) {
  return `${Number(place.latitude.toFixed(6))},${Number(place.longitude.toFixed(6))}`;
}

// Generate share links from the selected place(s), so the QR never includes a private list URL,
// an account index or the person's notes. When only a name is known, the link opens a Maps search.
export function placeShareUrl(place) {
  const cid = stableMapId(place, 'cid:', /^\d{1,20}$/);
  if (cid) return `https://www.google.com/maps?cid=${cid}`;
  const id = stableMapId(place, 'google:', /^[\w-]{3,256}$/);
  const query = hasCoordinates(place) ? planCoordinates(place) : uniqueLabels([place.name, place.address, place.city, place.region, place.country]).join(', ');
  const params = new URLSearchParams({ api: '1', query });
  if (id) params.set('query_place_id', id);
  // Keep the code reasonably compact, even for a very long imported address.
  if ((mapSearchBase + params).length > 1200) {
    params.set('query', uniqueLabels([place.name, place.city, place.country]).join(', '));
    if ((mapSearchBase + params).length > 1200) params.set('query', [...place.name].slice(0, 60).join(''));
  }
  return mapSearchBase + params;
}

export function walkShareUrl(first, second) {
  if (!hasCoordinates(first) || !hasCoordinates(second)) return '';
  const params = new URLSearchParams({
    api: '1', origin: planCoordinates(first), destination: planCoordinates(second), travelmode: 'walking',
  });
  for (const [field, place] of [['origin_place_id', first], ['destination_place_id', second]]) {
    const id = stableMapId(place, 'google:', /^[\w-]{3,256}$/);
    if (id) params.set(field, id);
  }
  return directionsBase + params;
}

export function planQr(url) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  // Four white modules on each side are needed by scanners. All rendering takes place in memory.
  return code.createDataURL(5, 20);
}

export function localPlanTime(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function parsePlanTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  // Browsers normalize impossible days and times during daylight-saving changes.
  return Number.isFinite(date.getTime()) && localPlanTime(date) === value ? date : null;
}

const planText = value => String(value).replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n')
  .replace(/[;,]/g, '\\$&').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
function icalDate(date) {
  const formatted = date.toISOString();
  if (!/^\d{4}-/.test(formatted)) throw new RangeError('Calendar year out of range');
  return formatted.replace(/[-:]|\.\d{3}/g, '');
}

// RFC 5545 counts bytes, so fold between Unicode code points and include the continuation space.
function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let output = '';
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (bytes + length > 75) {
      output += '\r\n ';
      bytes = 1;
    }
    output += char;
    bytes += length;
  }
  return output;
}

export function calendarPlan(places, start, minutes, now = new Date(), id = newId()) {
  const end = new Date(start.getTime() + minutes * 60000);
  const url = places.length === 2 ? walkShareUrl(...places) : placeShareUrl(places[0]);
  const title = places.map(place => place.name).join(' + ');
  const address = places.map(place => uniqueLabels([place.name, place.address, place.city, place.country]).join(', ')).join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlacesVault//Plans//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${id}@placesvault.local`, `DTSTAMP:${icalDate(now)}`,
    `DTSTART:${icalDate(start)}`, `DTEND:${icalDate(end)}`, `SUMMARY:${planText(title)}`,
    `LOCATION:${planText(address)}`, `DESCRIPTION:${planText(url)}`, `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].map(foldCalendarLine).join('\r\n') + '\r\n';
}
