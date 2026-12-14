// Types for shared/i18n.js (plain JS, used by the server too).
export type Locale = 'vi' | 'en';
export type Params = Record<string, string | number | null | undefined>;
export const LOCALES: Locale[];
export const DEFAULT_LOCALE: Locale;
export const LOCALE_NAMES: Record<Locale, string>;
export const LOCALE_TAGS: Record<Locale, string>;
export function setLocaleGetter(fn: () => string): void;
export function currentLocale(): Locale;
export function localeTag(locale?: string): string;
export function matchLocale(value: string | null | undefined): Locale | null;
export function normLocale(l: string | null | undefined): Locale;
export function translate(locale: string, text: string, params?: Params): string;
export function t(text: string, params?: Params): string;
export function tx<T extends string>(text: T): T;
export function registerCatalog(locale: string, dict: Record<string, unknown>): void;
export function hasCatalog(locale: string): boolean;
