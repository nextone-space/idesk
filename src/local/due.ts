// "Gửi báo giá mai 17h" / "Send the quote tomorrow 5pm" → title + due date.
import { ymd } from '../shared/dates.js';

const DAY_WORDS: [RegExp, number][] = [
  [/(^|\s)(hôm nay|tối nay|chiều nay|sáng nay|nay|today|tonight)(?=\s|$|[,.])/i, 0],
  [/(^|\s)(ngày mai|sáng mai|chiều mai|tối mai|mai|tomorrow)(?=\s|$|[,.])/i, 1],
  [/(^|\s)(ngày kia|ngày mốt|mốt|day after tomorrow)(?=\s|$|[,.])/i, 2],
];
// "day after tomorrow" must be tried before "tomorrow".
const DAY_ORDER = [DAY_WORDS[2]!, DAY_WORDS[0]!, DAY_WORDS[1]!];
const TIME_VI = /(^|\s)(?:lúc\s+)?(\d{1,2})(?:h|g|:|\s?giờ\s?)(\d{2})?(?:\s*(sáng|chiều|tối|am|pm))?(?=\s|$|[,.])/i;
const TIME_EN = /(^|\s)(?:at\s+)?(\d{1,2})()\s?(am|pm)(?=\s|$|[,.])/i;

/** Links are left untouched. */
export function parseDueText(text: string): { title: string; due: string | null } {
  let rest = text;
  let days: number | null = null;
  let evening = false;
  for (const [re, n] of DAY_ORDER) {
    const m = re.exec(rest);
    if (m) {
      days = n;
      if (/chiều|tối|tonight/i.test(m[2]!)) evening = true;
      rest = rest.slice(0, m.index) + m[1] + rest.slice(m.index + m[0].length);
      break;
    }
  }
  let time = '';
  const tm = TIME_VI.exec(rest) || TIME_EN.exec(rest);
  if (tm) {
    let h = Number(tm[2]);
    const min = Number(tm[3] || 0);
    const half = (tm[4] || '').toLowerCase();
    if ((/chiều|tối|pm/.test(half) || (evening && !half)) && h < 12) h += 12;
    if (half === 'am' && h === 12) h = 0;
    if (h <= 23 && min <= 59) {
      time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      rest = rest.slice(0, tm.index) + tm[1] + rest.slice(tm.index + tm[0].length);
    }
  }
  if (days === null && !time) return { title: text.trim(), due: null };
  const d = new Date();
  d.setDate(d.getDate() + (days ?? 0));
  const title = rest.replace(/\s+(lúc|vào|trước|at|by|on)\s*$/i, '').replace(/\s{2,}/g, ' ').replace(/[\s,]+$/, '').trim();
  return { title: title || text.trim(), due: ymd(d) + (time ? 'T' + time : '') };
}
