// Small display helpers shared by the app and the web-admin.
import { t } from './i18n';

/** "Nguyễn Minh" → "NM", "lan@x.vn" → "LX". */
export const initials = (s: string) => s.trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** "Chrome trên Windows" from a User-Agent. */
export function device(ua: string | null) {
  if (!ua) return t('Không rõ thiết bị');
  const b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ua.slice(0, 40);
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? t('{browser} trên {os}', { browser: b, os }) : b;
}
