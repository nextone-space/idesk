// Shared by the server (Node) and the web app (Vite): link/shortcut detection and text helpers.
// Plain ESM JavaScript, no dependencies.
import { t } from './i18n.js';

/** Spaces ("không gian"): fixed set, each with its own colours. Labels are getters: they follow the current locale. */
export const SPACES = {
  web: { label: 'Website', bg: '#E8EEFD', fg: '#2346B8', paper: '#F4F7FE', dot: '#2F55D4', dark: '#26304F', darkFg: '#C7D4FF' },
  mkt: { label: 'Marketing', bg: '#FDEFD9', fg: '#8A4A06', paper: '#FEF8EE', dot: '#D9801A', dark: '#3A2E1C', darkFg: '#F8D08A' },
  learn: { get label() { return t('Học tập'); }, bg: '#EFEAFC', fg: '#5735B0', paper: '#F7F4FE', dot: '#7A52E0', dark: '#2F2747', darkFg: '#D7C9FF' },
  me: { get label() { return t('Cá nhân'); }, bg: '#E2F3E8', fg: '#1D6B3C', paper: '#F2F9F5', dot: '#2E9E5B', dark: '#1F3A2A', darkFg: '#B9EBCB' },
};
export const SPACE_IDS = Object.keys(SPACES);
export const space = (id) => SPACES[id] || SPACES.me;

/** Shortcut types: label, background, foreground (blue = web, orange = folder, purple = app). */
export const SHORTCUT_LOOK = {
  web: { label: 'Web', bg: '#E8EEFD', fg: '#2346B8', letter: 'W' },
  folder: { get label() { return t('Thư mục'); }, bg: '#FDEFD9', fg: '#8A4A06', letter: 'T' },
  app: { get label() { return t('Ứng dụng'); }, bg: '#EFEAFC', fg: '#5735B0', letter: 'A' },
};
export const SHORTCUT_ORDER = ['web', 'folder', 'app'];

export const APP_NAMES = {
  vscode: 'VS Code', slack: 'Slack', obsidian: 'Obsidian', figma: 'Figma', notion: 'Notion', zoommtg: 'Zoom',
  spotify: 'Spotify', mailto: 'Thư', tel: 'Gọi', cursor: 'Cursor', jetbrains: 'JetBrains', things: 'Things',
  msteams: 'Teams', discord: 'Discord', tg: 'Telegram', zalo: 'Zalo', onenote: 'OneNote', vscodium: 'VSCodium',
};

const DOMAIN_RE = /^([a-z0-9-]+\.)+[a-z]{2,}(\/|$|\?|#|:\d)/i;

/** 'web' | 'folder' | 'app' | null for a pasted string (spec §6.2). */
export function detectShortcut(raw) {
  const t = String(raw ?? '').trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t) || DOMAIN_RE.test(t)) return 'web';
  if (/^file:\/\//i.test(t) || /^(\/|~\/|~$|[a-zA-Z]:[\\/]|\\\\)/.test(t)) return 'folder';
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return 'app';
  return null;
}

const tidy = (s) => {
  try { s = decodeURIComponent(s); } catch { /* keep as is */ }
  return s.replace(/[-_]+/g, ' ').trim();
};

/** Windows path or file URI -> file:///C:/... ; POSIX path -> file:///... ; ~ kept (resolved by the desktop opener). */
export function toFileUri(t) {
  if (/^file:\/\//i.test(t)) return t;
  if (/^[a-zA-Z]:[\\/]/.test(t)) return 'file:///' + t.replace(/\\/g, '/');
  if (/^\\\\/.test(t)) return 'file:' + t.replace(/\\/g, '/');
  return 'file://' + t;
}

/** Build a shortcut { type, uri, name, display } from what the user pasted, or null. */
export function buildShortcut(raw) {
  const t = String(raw ?? '').trim();
  const type = detectShortcut(t);
  if (!type) return null;
  let uri = t, name = t, display = t;
  if (type === 'web') {
    uri = /^https?:/i.test(t) ? t : 'https://' + t;
    try {
      const u = new URL(uri);
      name = u.hostname.replace(/^www\./, '');
      display = name + (u.pathname !== '/' ? u.pathname : '') + u.search;
    } catch { /* keep raw */ }
  } else if (type === 'folder') {
    uri = toFileUri(t);
    let path = t.replace(/^file:\/\//i, '');
    if (/^\/[a-zA-Z]:\//.test(path)) path = path.slice(1);
    const segs = path.replace(/\\/g, '/').split('/').filter(Boolean);
    name = tidy(segs[segs.length - 1] || path);
    display = path;
  } else {
    const scheme = t.split(':')[0].toLowerCase();
    const rest = t.slice(scheme.length + 1).replace(/^\/\//, '');
    const segs = rest.split(/[?#]/)[0].split('/').filter(Boolean);
    let last = segs.pop() || '';
    if (!last) {
      const q = rest.split('?')[1] || '';
      const p = new URLSearchParams(q);
      last = p.get('vault') || p.get('id') || p.get('channel') || '';
    }
    const app = APP_NAMES[scheme] || scheme.charAt(0).toUpperCase() + scheme.slice(1);
    name = app + (last && scheme !== 'mailto' && scheme !== 'tel' ? ' — ' + tidy(last) : scheme === 'mailto' || scheme === 'tel' ? ' — ' + rest : '');
    display = t;
  }
  return { type, uri, name, display };
}

// A link inside free text: http(s), bare domain with a path or a known TLD, file://, ~/..., C:\..., or app://...
const LINK_RE = /((?:https?:\/\/)[^\s]+|file:\/\/[^\s]+|~\/[^\s]+|[a-zA-Z]:\\[^\s]+|\b[a-z][a-z0-9+.-]*:\/\/[^\s]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|dev|app|vn|co|ai|me|so|gg|ly|xyz|info|edu|gov|design|site|page|link|tech|cloud)(?:\/[^\s]*)?)/i;

/** First link inside free text -> { url, title, domain, type, raw } (link chip / preview), or null. */
export function parseLink(text) {
  const m = String(text ?? '').match(LINK_RE);
  if (!m) return null;
  const raw = m[1].replace(/[),.;!?]+$/, '');
  const sc = buildShortcut(raw);
  if (!sc) return null;
  if (sc.type === 'web') {
    let domain = raw, seg = '';
    try {
      const u = new URL(sc.uri);
      domain = u.hostname.replace(/^www\./, '');
      seg = u.pathname.split('/').filter(Boolean).pop() || '';
    } catch { /* ignore */ }
    const path = tidy(seg);
    const title = path && !/^[a-z0-9]{1,6}$/i.test(path) ? path.charAt(0).toUpperCase() + path.slice(1) : domain;
    return { url: sc.uri, title, domain, type: 'web', raw };
  }
  return { url: sc.uri, title: sc.name, domain: sc.type === 'folder' ? 'thư mục' : sc.name.split(' — ')[0], type: sc.type, raw };
}

/** Text with the first link removed (task/note title when a link was pasted). */
export function stripLink(text) {
  return String(text ?? '').replace(LINK_RE, '').replace(/\s+[—–-]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
}

/** Lower-case, no Vietnamese diacritics: "Báo giá" -> "bao gia". */
export function fold(t) {
  return String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

/** True when every word of the query appears in the haystack, accents ignored. */
export function matches(query, ...hay) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = fold(hay.join(' '));
  return words.every((w) => h.includes(w));
}
