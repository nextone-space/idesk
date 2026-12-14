// The logo of Bàn làm việc: a "bento desk" — the desk (dark tile) holding three pieces of a work day:
// the main work (tall cobalt card), a note (light card) and the focus timer (amber dot).
// The same drawing is the favicon (web/public/favicon.svg, admin/public/favicon.svg) and web/public/logo.svg.
// Colours are fixed (not CSS variables) so the mark looks the same everywhere, also on dark backgrounds.
import { useId } from 'react';
import { t } from '../i18n';

export const LOGO_COLORS = { desk: '#1A1B1E', work: '#2F55D4', note: '#FBFAF7', focus: '#F5A524' } as const;

/** The square mark. `title` makes it an image with a name; without it, it is decorative. */
export function LogoMark({ size = 32, title, ring = false }: { size?: number; title?: string; ring?: boolean }) {
  const id = useId();
  const c = LOGO_COLORS;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-labelledby={title ? id : undefined} style={{ flex: 'none', display: 'block' }}>
      {title && <title id={id}>{title}</title>}
      <rect width="48" height="48" rx="13" fill={c.desk} />
      {ring && <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="12.25" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="1.5" />}
      <rect x="10" y="10" width="13" height="28" rx="4.5" fill={c.work} />
      <rect x="26" y="10" width="12" height="12" rx="4" fill={c.note} />
      <circle cx="32" cy="32" r="6" fill={c.focus} />
    </svg>
  );
}

/** Mark + name. `tone="light"` for dark backgrounds. */
export function Logo({ size = 32, tone = 'dark', sub }: { size?: number; tone?: 'dark' | 'light'; sub?: string }) {
  return (
    <span className="logo" data-tone={tone} style={{ gap: Math.round(size * 0.34) }}>
      <LogoMark size={size} ring={tone === 'light'} />
      <span className="logo-name" style={{ fontSize: Math.round(size * 0.56) }}>{t('Bàn làm việc')}{sub && <span className="logo-sub">{sub}</span>}</span>
    </span>
  );
}
