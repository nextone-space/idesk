// Every keyboard shortcut, in one place: the "?" dialog and Cài đặt › Phím tắt both render this list.
// Global ones are handled in App.tsx; the others live in their components (noted in `where`).

import { t, tx } from '@ui/i18n';

export interface Shortcut { keys: string[][]; label: string; where?: string; assistant?: boolean } // assistant: only with the assistant permission
export interface ShortcutGroup { title: string; items: Shortcut[] }

/** ⌘ on a Mac, Ctrl elsewhere. */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

const RAW_SHORTCUTS: ShortcutGroup[] = [
  { title: tx('Mọi nơi'), items: [
    { keys: [[MOD, 'K']], label: tx('Tìm mọi thứ') },
    { keys: [['Alt', '1…5']], label: tx('Đổi chế độ A…E') },
    { keys: [['Alt', 'A']], label: tx('Mở / ẩn trợ lý'), assistant: true },
    { keys: [['Alt', 'N']], label: tx('Trợ lý: bắt đầu phiên mới (phiên cũ vào lịch sử)'), assistant: true },
    { keys: [['?']], label: tx('Xem bảng phím tắt này') },
    { keys: [['Esc']], label: tx('Đóng hộp thoại, ngăn trợ lý, thoát Focus toàn màn hình') },
  ] },
  { title: tx('Nhập liệu'), items: [
    { keys: [['Enter']], label: tx('Thêm việc, ghi chú, lối tắt; gửi tin cho trợ lý') },
    { keys: [['↑', '↓'], ['Enter']], label: tx('Chọn và mở kết quả'), where: tx('Tìm mọi thứ') },
    { keys: [['Tab']], label: tx('Tạo mới từ chữ đang gõ'), where: tx('Tìm mọi thứ') },
    { keys: [[MOD, 'Enter']], label: tx('Hỏi trợ lý với chữ đang gõ'), where: tx('Tìm mọi thứ'), assistant: true },
  ] },
  { title: tx('Sắp xếp'), items: [
    { keys: [['Alt', '←', '→'], ['Alt', '↑', '↓']], label: tx('Chuyển cột / đổi thứ tự thẻ'), where: tx('Kanban') },
    { keys: [['↑', '↓', '←', '→']], label: tx('Di chuyển thẻ đang chọn (Shift: bước lớn)'), where: tx('Bàn tự do') },
    { keys: [['↑', '↓', '←', '→']], label: tx('Trên nút góc: đổi kích thước thẻ (Shift: bước lớn)'), where: tx('Bàn tự do') },
    { keys: [['←', '→'], ['↑', '↓']], label: tx('Trên nút góc: thêm/bớt cột, hàng'), where: tx('Bảng widget · Sắp xếp bàn') },
  ] },
];

/** Same list, its texts translated when read (getters), so it follows the UI language. */
export const SHORTCUTS: ShortcutGroup[] = RAW_SHORTCUTS.map((g) => ({
  get title() { return t(g.title); },
  items: g.items.map((it) => ({
    keys: it.keys,
    assistant: it.assistant,
    get label() { return t(it.label); },
    get where() { return it.where === undefined ? undefined : t(it.where); },
  })),
}));

/** True when the key press is going into a text field (then single-key shortcuts like "?" must not fire). */
export function typingIn(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

/** Is the key meant for the drawing canvas? */
export const inCanvas = (target: EventTarget | null) => target instanceof Element && !!target.closest('.excalidraw');
