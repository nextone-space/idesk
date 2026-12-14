// "VI | EN": switches the UI language at once; `save` also stores it on the account (app or web-admin).
import { setLocale, useLocale, LOCALES, LOCALE_NAMES, t, type Locale } from './i18n';

export function LanguageSwitcher({ save, className }: { save?: (l: Locale) => Promise<unknown>; className?: string }) {
  const cur = useLocale();
  const pick = (l: Locale) => {
    if (l === cur) return;
    void setLocale(l);
    save?.(l).catch(() => { /* the choice still applies in this browser */ });
  };
  return (
    <div role="radiogroup" aria-label={t('Ngôn ngữ')} className={'lang-switch' + (className ? ' ' + className : '')}>
      {(LOCALES as Locale[]).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={cur === l} lang={l} title={LOCALE_NAMES[l]}
          aria-label={LOCALE_NAMES[l]} onClick={() => pick(l)}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}
