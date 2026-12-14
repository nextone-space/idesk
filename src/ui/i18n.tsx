// The browser side of shared/i18n.js: the UI's current language, kept in localStorage and on the account.
// t() / tx() come from shared/i18n.js (Vietnamese text is the key). Changing the language re-renders the tree under
// <I18nRoot> (it is keyed by the locale), so every t() call reads the new language.
import { Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { translate, registerCatalog, hasCatalog } from '../shared/i18n.js';
import { t, tx, setLocaleGetter, matchLocale, normLocale, LOCALES, LOCALE_NAMES, localeTag, currentLocale } from '../shared/i18n.js';

export { t, tx, LOCALES, LOCALE_NAMES, localeTag, currentLocale };
export type Locale = 'vi' | 'en';

const KEY = 'idesk.locale';
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

// The language the page starts in; its catalog is loaded by i18nReady() before the first render.
let locale: Locale = (matchLocale(stored()) || matchLocale(navigator.language) || 'vi') as Locale;
setLocaleGetter(() => locale);
document.documentElement.lang = locale;

/** Load a language's catalog (English is its own chunk, fetched only when needed). */
async function loadCatalog(l: Locale) {
  if (hasCatalog(l)) return;
  if (l === 'en') registerCatalog('en', (await import('../shared/locales/en/index.js')).default);
}
/** Resolves when the starting language can be shown (main.tsx renders after it). */
export const i18nReady = () => loadCatalog(locale).catch(() => { locale = 'vi'; });

const listeners = new Set<() => void>();

/** Switch the UI language (local only; saving it on the account is the caller's job). */
export async function setLocale(next: string | null | undefined) {
  const l = normLocale(next) as Locale;
  try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
  if (l === locale) return;
  await loadCatalog(l);
  locale = l;
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

/** Use the account's saved language, unless this browser already chose one. */
export function adoptAccountLocale(saved: string | null | undefined) {
  if (saved && !stored()) void setLocale(saved);
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useLocale = () => useSyncExternalStore(subscribe, () => locale);

/** Re-renders (remounts) its children when the language changes. */
export function I18nRoot({ children }: { children: ReactNode }) {
  const l = useLocale();
  return <Fragment key={l}>{children}</Fragment>;
}

/** Like t(), but placeholders may be React nodes: tn('Nhấn {key} để đóng', { key: <kbd>Esc</kbd> }). */
export function tn(text: string, parts: Record<string, ReactNode>): ReactNode {
  const s = translate(locale, text);
  const out: ReactNode[] = [];
  let last = 0, i = 0;
  for (const m of s.matchAll(/\{(\w+)\}/g)) {
    if (!(m[1]! in parts)) continue;
    out.push(s.slice(last, m.index), <Fragment key={i++}>{parts[m[1]!]}</Fragment>);
    last = m.index! + m[0].length;
  }
  out.push(s.slice(last));
  return <>{out}</>;
}
