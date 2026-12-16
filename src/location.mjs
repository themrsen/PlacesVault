import { countryShapes } from './country-shapes.mjs';
import { fold } from './places.mjs';

// Countries as Google, people and other apps write them: the Turkish name first, then the ISO code and other names.
// "Spain", "España", "İspanya" and "ES" then count as one country.
const countryNames = [
  'Türkiye|TR|Turkey|Turkiye|Turquía|Turquie|Türkei', 'İspanya|ES|Spain|España|Espagne|Spanien|Espanya',
  'Fransa|FR|France|Francia|Frankreich', 'İtalya|IT|Italy|Italia|Italie|Italien',
  'Almanya|DE|Germany|Deutschland|Alemania|Allemagne',
  'Birleşik Krallık|GB|United Kingdom|UK|Great Britain|İngiltere|England|Scotland|Wales|Northern Ireland|Reino Unido|Royaume-Uni|Vereinigtes Königreich',
  'Amerika Birleşik Devletleri|US|United States|USA|United States of America|ABD|Estados Unidos|EE. UU.|EEUU|États-Unis|Vereinigte Staaten',
  'Portekiz|PT|Portugal', 'Yunanistan|GR|Greece|Ελλάδα|Ellada|Grecia|Grèce|Griechenland',
  'Hollanda|NL|Netherlands|The Netherlands|Nederland|Países Bajos|Pays-Bas|Niederlande',
  'Belçika|BE|Belgium|België|Belgique|Bélgica|Belgien', 'İsviçre|CH|Switzerland|Schweiz|Suisse|Svizzera|Suiza',
  'Avusturya|AT|Austria|Österreich|Autriche',
  'Çekya|CZ|Czechia|Czech Republic|Çek Cumhuriyeti|Česko|Česká republika|Chequia|República Checa|Tschechien|Tchéquie',
  'Macaristan|HU|Hungary|Magyarország|Hungría|Hongrie|Ungarn', 'Polonya|PL|Poland|Polska|Polonia|Pologne|Polen',
  'Hırvatistan|HR|Croatia|Hrvatska|Croacia|Croatie|Kroatien', 'Slovenya|SI|Slovenia|Slovenija|Eslovenia|Slovénie|Slowenien',
  'Slovakya|SK|Slovakia|Slovensko|Eslovaquia|Slovaquie|Slowakei', 'Danimarka|DK|Denmark|Danmark|Dinamarca|Danemark|Dänemark',
  'İsveç|SE|Sweden|Sverige|Suecia|Suède|Schweden', 'Norveç|NO|Norway|Norge|Noruega|Norvège|Norwegen',
  'Finlandiya|FI|Finland|Suomi|Finlandia|Finlande|Finnland', 'İzlanda|IS|Iceland|Ísland|Islandia|Islande',
  'İrlanda|IE|Ireland|Éire|Irlanda|Irlande|Irland', 'Lüksemburg|LU|Luxembourg|Luxemburg|Luxemburgo|Lëtzebuerg',
  'Monako|MC|Monaco|Mónaco', 'Andorra|AD|Andorre', 'San Marino|SM|Saint-Marin', 'Lihtenştayn|LI|Liechtenstein',
  'Vatikan|VA|Vatican City|Vatican|Città del Vaticano|Ciudad del Vaticano', 'Malta|MT|Malte',
  'Kıbrıs|CY|Cyprus|Κύπρος|Kibris|Chipre|Chypre|Zypern', 'Romanya|RO|Romania|România|Rumania|Roumanie|Rumänien',
  'Bulgaristan|BG|Bulgaria|България|Bulgarie|Bulgarien', 'Sırbistan|RS|Serbia|Србија|Srbija|Serbie|Serbien',
  'Bosna-Hersek|BA|Bosna Hersek|Bosnia and Herzegovina|Bosna i Hercegovina|Bosnia y Herzegovina|Bosnie-Herzégovine',
  'Karadağ|ME|Montenegro|Crna Gora|Monténégro', 'Arnavutluk|AL|Albania|Shqipëria|Shqipëri|Albanie|Albanien',
  'Kuzey Makedonya|MK|North Macedonia|Северна Македонија|Macedonia del Norte|Macédoine du Nord|Nordmazedonien',
  'Kosova|XK|Kosovo|Kosovë', 'Estonya|EE|Estonia|Eesti|Estonie|Estland', 'Letonya|LV|Latvia|Latvija|Letonia|Lettonie|Lettland',
  'Litvanya|LT|Lithuania|Lietuva|Lituania|Lituanie|Litauen', 'Ukrayna|UA|Ukraine|Україна|Ucrania',
  'Moldova|MD|Moldavia|Moldavie', 'Rusya|RU|Russia|Россия|Rusia|Russie|Russland',
  'Gürcistan|GE|Georgia|საქართველო|Géorgie|Georgien', 'Azerbaycan|AZ|Azerbaijan|Azərbaycan|Azerbaiyán|Azerbaïdjan|Aserbaidschan',
  'Ermenistan|AM|Armenia|Հայաստան|Arménie|Armenien', 'Mısır|EG|Egypt|مصر|Egipto|Égypte|Ägypten',
  'Fas|MA|Morocco|المغرب|Maroc|Marruecos|Marokko', 'Tunus|TN|Tunisia|تونس|Tunisie|Túnez|Tunesien',
  'Birleşik Arap Emirlikleri|AE|United Arab Emirates|UAE|الإمارات العربية المتحدة|Emiratos Árabes Unidos|Émirats arabes unis|Vereinigte Arabische Emirate',
  'Katar|QA|Qatar|قطر|Catar', 'Suudi Arabistan|SA|Saudi Arabia|السعودية|Arabia Saudita|Arabie saoudite|Saudi-Arabien',
  'Umman|OM|Oman|عُمان|Omán', 'Kuveyt|KW|Kuwait|الكويت|Koweït', 'Bahreyn|BH|Bahrain|البحرين|Baréin|Bahreïn',
  'Ürdün|JO|Jordan|الأردن|Jordania|Jordanie|Jordanien', 'Lübnan|LB|Lebanon|لبنان|Líbano|Liban|Libanon',
  'İsrail|IL|Israel|ישראל|Israël', 'İran|IR|Iran|ایران|Irán', 'Hindistan|IN|India|भारत|Inde|Indien',
  'Japonya|JP|Japan|日本|Japón|Japon', 'Çin|CN|China|中国|Chine', 'Hong Kong|HK|香港',
  'Tayvan|TW|Taiwan|台灣|台湾|Taiwán|Taïwan', 'Güney Kore|KR|South Korea|Korea|Republic of Korea|대한민국|Corea del Sur|Corée du Sud|Südkorea',
  'Tayland|TH|Thailand|ประเทศไทย|Tailandia|Thaïlande', 'Vietnam|VN|Việt Nam|Viet Nam',
  'Endonezya|ID|Indonesia|Indonésie|Indonesien', 'Malezya|MY|Malaysia|Malasia|Malaisie',
  'Singapur|SG|Singapore|Singapour', 'Filipinler|PH|Philippines|Pilipinas|Filipinas', 'Sri Lanka|LK',
  'Maldivler|MV|Maldives|Maldivas|Malediven', 'Nepal|NP|Népal', 'Özbekistan|UZ|Uzbekistan|Oʻzbekiston|Uzbekistán|Ouzbékistan|Usbekistan',
  'Kazakistan|KZ|Kazakhstan|Қазақстан|Kazajistán', 'Avustralya|AU|Australia|Australie|Australien',
  'Yeni Zelanda|NZ|New Zealand|Aotearoa|Nueva Zelanda|Nouvelle-Zélande|Neuseeland', 'Kanada|CA|Canada|Canadá',
  'Meksika|MX|Mexico|México|Mexique|Mexiko', 'Küba|CU|Cuba|Kuba', 'Kosta Rika|CR|Costa Rica',
  'Dominik Cumhuriyeti|DO|Dominican Republic|República Dominicana|République dominicaine',
  'Brezilya|BR|Brazil|Brasil|Brésil|Brasilien', 'Arjantin|AR|Argentina|Argentine|Argentinien', 'Şili|CL|Chile|Chili',
  'Peru|PE|Perú|Pérou', 'Kolombiya|CO|Colombia|Colombie|Kolumbien', 'Güney Afrika|ZA|South Africa|Sudáfrica|Afrique du Sud|Südafrika',
  'Kenya|KE|Kenia', 'Tanzanya|TZ|Tanzania|Tanzanie|Tansania',
];
const countryByName = new Map();
const countryByCode = new Map();
const englishCountries = new Map();
const displayNames = new Intl.DisplayNames('en-US', { type: 'region' });
export function countryLabel(name, locale) {
  return locale === 'en-US' ? englishCountries.get(name) || name : name;
}
for (const entry of countryNames) {
  const [name, code, ...others] = entry.split('|');
  countryByCode.set(code, name);
  englishCountries.set(name, displayNames.of(code));
  for (const alias of [name, ...others]) countryByName.set(fold(alias), name);
}

// An address can end with a postal code next to the country, as in "1051 Hungary" or "Singapore 018956", and a place
// out at sea is "near" one: "Yunanistan yakınında", "Near Greece", "Cerca de Grecia".
const countryInPart = part => countryByName.get(fold(part.replace(/^\d[\d\s-]*\s+|\s+\d[\d\s-]*$/gu, '')
  .replace(/\s+yakınında$|^near\s+|^cerca de\s+/iu, '')));

const addressParts = address => String(address || '').split(/,|\s+-\s+/u).map(part => part.trim()).filter(Boolean);

const locality = String.raw`\p{Lu}[\p{L}\p{M} .’'\-]{1,59}?`;
const postalCode = String.raw`(?:[A-Z]{1,2}-)?(?:\d{2}-\d{3}|\d{4}-\d{3}|\d{4}\s?[A-Z]{2}|\d{3}\s\d{2}|\d{4,6})`;
// A district number or an Italian province code after the town: "Praha 1", "Roma RM".
const townEnd = String.raw`(?:\s+(?:\d{1,2}|[A-Z]{2}))?`;
// Turkish addresses name the district, then the province: "34710 Kadıköy/İstanbul".
const turkishTown = new RegExp(String.raw`^(?:\d{5}\s+)?\p{Lu}[^/\d]*\/\s*(${locality})$`, 'u');
const cityForms = [
  turkishTown,
  // Most of Europe and Latin America put the postal code first: "28014 Madrid", "1100-148 Lisboa".
  new RegExp(String.raw`^${postalCode}\s+(${locality})${townEnd}$`, 'u'),
  // Others put it after the town: "London SW1A 1AA", "Athina 105 58", "Sydney NSW 2000", "Tokyo 131-0045".
  new RegExp(String.raw`^(${locality})\s+(?:[A-Z]{1,2}\d[A-Z\d]?\s\d[A-Z]{2}|\d{3}\s\d{2}|[A-Z]{2,3}\s\d{4}|\d{3}-\d{4})$`, 'u'),
];
// Parts with only a postal code or a state code, such as "NY 10001", "ON M5V 3L9", "CDMX" and "01310-200".
const codeOnly = /^(?:[A-Z]{2,4}|[A-Z]{2}\s+\d{5}(?:-\d{4})?|[A-Z]{2}\s+[A-Z]\d[A-Z]\s?\d[A-Z]\d|[\d\s-]+)$/u;
const plainTown = /^\p{Lu}[\p{L}\p{M}.’'\-]*(?:\s+[\p{L}\p{M}.’'\-]+){0,3}$/u;

// Country borders, read from their compact form the first time a place's address names no country.
let borders;
const steps = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function decodeRings(text) {
  let at = 0;
  const next = () => {
    let value = 0;
    let factor = 1;
    let digit;
    do {
      digit = steps.indexOf(text[at++]);
      value += (digit & 31) * factor;
      factor *= 32;
    } while (digit & 32);
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  const rings = [];
  while (at < text.length) {
    const ring = new Float64Array(next() * 2);
    for (let index = 0, x = 0, y = 0; index < ring.length; index += 2) {
      x += next();
      y += next();
      ring[index] = x / 100;
      ring[index + 1] = y / 100;
    }
    rings.push(ring);
  }
  return rings;
}

// Each ring keeps its own box, so a point is only measured against the islands and borders near it.
function ringBox(ring) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let index = 0; index < ring.length; index += 2) {
    box[0] = Math.min(box[0], ring[index]);
    box[1] = Math.min(box[1], ring[index + 1]);
    box[2] = Math.max(box[2], ring[index]);
    box[3] = Math.max(box[3], ring[index + 1]);
  }
  return box;
}

function countryBorders() {
  borders ??= countryShapes.map(([code, name, text]) => {
    const rings = decodeRings(text).map(points => ({ points, box: ringBox(points) }));
    const box = [Math.min(...rings.map(ring => ring.box[0])), Math.min(...rings.map(ring => ring.box[1])),
      Math.max(...rings.map(ring => ring.box[2])), Math.max(...rings.map(ring => ring.box[3]))];
    return { name: countryByCode.get(code) || name, rings, box, area: (box[2] - box[0]) * (box[3] - box[1]) };
  });
  return borders;
}

// Even-odd over every ring, so a country's lakes and enclaves (San Marino in Italy) fall outside it.
// A ring whose box lies wholly to one side of the point cannot be crossed by a ray going east from it.
function inside(rings, x, y) {
  let crossings = false;
  for (const { points: ring, box } of rings) {
    if (y < box[1] || y > box[3] || x > box[2]) continue;
    for (let index = 0, previous = ring.length - 2; index < ring.length; previous = index, index += 2) {
      const [ax, ay, bx, by] = [ring[index], ring[index + 1], ring[previous], ring[previous + 1]];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) crossings = !crossings;
    }
  }
  return crossings;
}

function distanceToRings(rings, x, y, stretch, reach) {
  let best = Infinity;
  for (const { points: ring, box } of rings) {
    if (x < box[0] - reach / stretch || x > box[2] + reach / stretch || y < box[1] - reach || y > box[3] + reach) continue;
    for (let index = 0, previous = ring.length - 2; index < ring.length; previous = index, index += 2) {
      const [ax, ay] = [ring[previous] * stretch, ring[previous + 1]];
      const [dx, dy] = [ring[index] * stretch - ax, ring[index + 1] - ay];
      const along = Math.max(0, Math.min(1, ((x * stretch - ax) * dx + (y - ay) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
      best = Math.min(best, Math.hypot(x * stretch - ax - along * dx, y - ay - along * dy));
    }
  }
  return best;
}

// Borders are drawn about two kilometres coarse, so a place on the shore or just offshore takes the nearest country
// within about 25 km. Where two countries hold a point, the smaller one is the enclave.
const shoreReach = 0.25;
const foundCountries = new Map();

export function countryAt(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
  const key = `${latitude},${longitude}`;
  if (foundCountries.has(key)) return foundCountries.get(key);
  const near = countryBorders().filter(({ box }) => longitude >= box[0] - shoreReach && longitude <= box[2] + shoreReach &&
    latitude >= box[1] - shoreReach && latitude <= box[3] + shoreReach);
  const holding = near.filter(({ rings }) => inside(rings, longitude, latitude)).sort((a, b) => a.area - b.area)[0];
  let found = holding?.name || '';
  if (!found) {
    const stretch = Math.cos(latitude * Math.PI / 180);
    let closest = shoreReach;
    for (const country of near) {
      const distance = distanceToRings(country.rings, longitude, latitude, stretch, closest);
      if (distance <= closest) [closest, found] = [distance, country.name];
    }
  }
  foundCountries.set(key, found);
  return found;
}

// The country of a place: the one it was saved with, else the last part of its address, else where its coordinates
// fall. Google leaves the person's own country out of addresses, which the coordinates make up for; without them,
// the Turkish address form still means Türkiye.
export function placeCountry(place) {
  const saved = String(place.country || '').trim();
  if (saved) return countryByName.get(fold(saved)) || countryByCode.get(saved.toUpperCase()) || saved;
  const parts = addressParts(place.address);
  // A one-part address may be just the country, as Google writes it for a whole region or an island.
  return (parts.length && countryInPart(parts.at(-1))) || countryAt(place.latitude, place.longitude) ||
    (parts.some(part => turkishTown.test(part)) ? 'Türkiye' : '');
}

// Addresses sometimes name a town by its district or province: "Düsseldorf-Stadtbezirk 1", "Berlin-Bezirk Pankow",
// "Salerno ili", "Province of Matera", "Capaccio Paestum SA". The town is the part that stays the same.
const townName = town => town.trim()
  .replace(/-(?:Stadtbezirk|Bezirk|Stadtteil|Ortsteil)\b.*$/u, '')
  .replace(/\s+(?:ili|Province|Provincia)$|^(?:Province of|Provincia di|Provincia de|Provincia del)\s+/u, '')
  .replace(/\s+[A-Z]{2}$/u, '');

// The city of a place: the one it was saved with, else read from the end of its address.
// When no pattern fits, a plain name right before the country (or a state code) is taken as the town.
export function placeCity(place) {
  const saved = String(place.city || '').trim();
  if (saved) return townName(saved.replace(/^.*\/\s*(?=\S)/u, ''));
  const parts = addressParts(place.address);
  let anchored = parts.length > 1 && Boolean(countryInPart(parts.at(-1)));
  if (anchored) parts.pop();
  for (const part of parts.reverse()) {
    const town = cityForms.map(form => part.match(form)?.[1]).find(Boolean);
    if (town) return townName(town);
    if (codeOnly.test(part)) anchored = true;
    else return anchored && plainTown.test(part) ? townName(part) : '';
  }
  return '';
}
