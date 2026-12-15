export const captureKey = 'mapsCapture';
export const checkpointKey = 'mapsCaptureCheckpoint';
export const archivePath = 'extension/archive.html';

export function isMapsPage(value) {
  try {
    const url = new URL(value);
    const google = /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/i;
    return url.protocol === 'https:' && google.test(url.hostname) &&
      (/^\/maps(?:\/|$)/.test(url.pathname) || url.hostname.startsWith('maps.'));
  } catch {
    return false;
  }
}
