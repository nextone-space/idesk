// Labels ("nhãn"): named by the user, any number per task / note, alongside the 4 fixed spaces.
// Shared by the server (validation) and the web app (colours). Plain ESM JavaScript, no dependencies.
import { t } from './i18n.js';

/** Label colours: id -> chip background / text (WCAG AA on each other) and a swatch dot. Names follow the locale. */
export const LABEL_COLORS = {
  gray: { get name() { return t('Xám'); }, bg: '#ECEBE8', fg: '#45433D', dot: '#8C8A83' },
  red: { get name() { return t('Đỏ'); }, bg: '#FCE5E3', fg: '#9B1C14', dot: '#D93B30' },
  orange: { get name() { return t('Cam'); }, bg: '#FDEBD8', fg: '#8A4106', dot: '#E07A1F' },
  yellow: { get name() { return t('Vàng'); }, bg: '#FAF0C8', fg: '#6E5200', dot: '#D9AE0F' },
  green: { get name() { return t('Xanh lá'); }, bg: '#DFF2E6', fg: '#1D6B3C', dot: '#2E9E5B' },
  teal: { get name() { return t('Xanh ngọc'); }, bg: '#D9F1F0', fg: '#0F5E5A', dot: '#1E9C95' },
  blue: { get name() { return t('Xanh dương'); }, bg: '#E3EBFD', fg: '#2346B8', dot: '#2F55D4' },
  purple: { get name() { return t('Tím'); }, bg: '#EEE8FC', fg: '#5735B0', dot: '#7A52E0' },
  pink: { get name() { return t('Hồng'); }, bg: '#FCE7F1', fg: '#962356', dot: '#D6478A' },
};
export const LABEL_COLOR_IDS = Object.keys(LABEL_COLORS);
export const DEFAULT_LABEL_COLOR = 'gray';
export const labelColor = (id) => LABEL_COLORS[id] || LABEL_COLORS[DEFAULT_LABEL_COLOR];

export const LABEL_NAME_MAX = 40;
export const LABELS_PER_ITEM_MAX = 20;

/** A label name as stored: trimmed, inner spaces collapsed, at most LABEL_NAME_MAX characters ('' when empty). */
export const cleanLabelName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, LABEL_NAME_MAX);
/** Key for "same name" checks: case and accents ignored ("Gấp" = "gap"). */
export const labelKey = (s) => cleanLabelName(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
