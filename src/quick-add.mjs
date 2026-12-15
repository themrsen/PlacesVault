import { mapsLink } from './places.mjs';

export const quickAddHash = '#yer-ekle=';
export const quickAddPrefix = 'placesVaultQuickAdd:';

export function quickAddFields(selection, link) {
  const text = typeof selection === 'string' ? selection.trim().replace(/\s+/gu, ' ') : '';
  const selectedLink = mapsLink(text);
  const mapsUrl = mapsLink(link) || selectedLink;
  let name = selectedLink ? '' : text;
  if (!name && mapsUrl) {
    const slug = new URL(mapsUrl).pathname.match(/^\/maps\/place\/([^/]+)/)?.[1];
    if (slug) {
      try { name = decodeURIComponent(slug.replace(/\+/g, ' ')); } catch { /* Let the user supply the place name. */ }
    }
  }
  name = name.trim().slice(0, 250);
  return name || mapsUrl ? { name, mapsUrl } : null;
}
