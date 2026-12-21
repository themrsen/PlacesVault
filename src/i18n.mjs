import { english } from './english.mjs';

const languageKey = 'placesvault:language';

export function preferredLanguage(browser, storage) {
  try {
    const saved = storage().getItem(languageKey);
    if (saved === 'en-US' || saved === 'tr') return saved;
  } catch { /* Storage may be disabled for local files. */ }
  return /^tr\b/i.test(browser) ? 'tr' : 'en-US';
}

// The background worker stores messages in Turkish. The popup translates them when displayed.
export const uiLocale = globalThis.window === globalThis
  ? preferredLanguage(navigator.language, () => localStorage) : 'tr';

// Tagged templates keep user data out of the translation keys. Substitute only once, even
// when a place name itself contains a placeholder, HTML, or another translated string.
export function translate(locale, source, ...values) {
  if (typeof source === 'string') return locale === 'en-US' && Object.hasOwn(english, source) ? english[source] : source;
  const key = source.reduce((text, part, index) => text + '{' + (index - 1) + '}' + part);
  return translate(locale, key).replace(/\{(\d+)(?::([^:}]+):([^}]+))?\}/g, (_, index, one, many) =>
    one ? String(values[index]) === '1' ? one : many : values[index]);
}
export const msg = translate.bind(null, uiLocale);

// Only translate the original HTML, before the app inserts names, notes, or list data.
export function mountLanguage(page, canReload, reportError, locale = uiLocale) {
  const selector = page.getElementById('language');
  page.documentElement.lang = selector.value = locale;
  if (locale === 'en-US') {
    const walker = page.createTreeWalker(page.body, 4);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.parentElement.matches('script,style')) continue;
      const key = text.data.trim();
      if (Object.hasOwn(english, key)) text.data = text.data.replace(key, () => english[key]);
    }
    for (const attr of ['aria-label', 'title', 'placeholder', 'label', 'alt']) {
      for (const item of page.querySelectorAll('[' + attr + ']')) {
        item.setAttribute(attr, translate(locale, item.getAttribute(attr)));
      }
    }
  }
  selector.addEventListener('change', () => {
    const next = selector.value;
    selector.value = locale;
    if (!canReload()) return;
    try {
      page.defaultView.localStorage.setItem(languageKey, next);
    } catch {
      reportError(translate(locale, 'Dil tercihi kaydedilemedi.'));
      return;
    }
    page.defaultView.location.reload();
  });
}

export function followLanguage(view, idle) {
  view.addEventListener('storage', ({ key, newValue }) => {
    if (key === languageKey && ['tr', 'en-US'].includes(newValue) && newValue !== uiLocale && idle()) {
      view.location.reload();
    }
  });
}
