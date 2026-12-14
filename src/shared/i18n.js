// Translations, shared by the server, the app (web/) and the web-admin (admin/).
//
// Gettext style: the Vietnamese text in the source IS the key. t('Thêm việc') returns it unchanged in Vietnamese
// and looks it up in the English catalog (shared/locales/en/*.js) otherwise; a missing entry falls back to the
// Vietnamese text, so nothing ever shows blank. `npm run i18n:check` (and a unit test) fails on missing entries.
//
//   t('Còn {n} việc', { n: 3 })   -> "Còn 3 việc" / "3 tasks left"   ({name} placeholders)
//   t('Người dùng@@vai trò')       -> "Người dùng" / "User": text after @@ is a context note, so one Vietnamese text
//                                     can have two English translations (never shown)
//   tx('Việc')                     -> marks a string for the catalog without translating it (tables built at import
//                                     time); translate at the point of use with t(TABLE[k]).
// An English entry is a string, or { one, other } chosen by params.n (plural).
// The current locale comes from a getter: the browser sets it to its UI state, the server to the request's locale.
// Catalogs are registered, not imported here: the server loads English at start (shared/locales/register.js), the
// browser only when English is chosen (its own chunk, ui/src/i18n.tsx).

export const LOCALES = ['vi', 'en'];
export const DEFAULT_LOCALE = 'vi';
export const LOCALE_NAMES = { vi: 'Tiếng Việt', en: 'English' };
/** BCP 47 tag for Intl / toLocaleString / speech. */
export const LOCALE_TAGS = { vi: 'vi-VN', en: 'en-US' };

const CATALOGS = {};
/** Make a locale's catalog available. */
export const registerCatalog = (locale, dict) => { CATALOGS[locale] = dict; };
export const hasCatalog = (locale) => locale === 'vi' || !!CATALOGS[locale];

let getLocale = () => DEFAULT_LOCALE;
/** Where t() reads the current locale from (browser: UI state; server: the request). */
export const setLocaleGetter = (fn) => { getLocale = fn; };
export const currentLocale = () => normLocale(getLocale());
export const localeTag = (locale = currentLocale()) => LOCALE_TAGS[normLocale(locale)];

/** "en-US,en;q=0.9" / "EN" / undefined -> a supported locale or null. */
export function matchLocale(value) {
  if (!value) return null;
  for (const part of String(value).split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase().slice(0, 2);
    if (LOCALES.includes(tag)) return tag;
  }
  return null;
}
export const normLocale = (l) => (LOCALES.includes(l) ? l : DEFAULT_LOCALE);

const fill = (s, params) => (params ? s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : m)) : s);

/** Translate `text` (Vietnamese source) into a locale. */
export function translate(locale, text, params) {
  const at = text.indexOf('@@');
  let s = at >= 0 ? text.slice(0, at) : text;
  if (locale !== 'vi') {
    const e = CATALOGS[locale]?.[text];
    if (typeof e === 'string') s = e;
    else if (e && typeof e === 'object') s = (params && Number(params.n) === 1 ? e.one : e.other) ?? e.other ?? s;
  }
  return fill(s, params);
}

/** Translate into the current locale. */
export const t = (text, params) => translate(currentLocale(), text, params);
/** Mark for the catalog only (no translation here). */
export const tx = (text) => text;
