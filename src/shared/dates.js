// Date helpers shared by server and web. Due dates are stored as local "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm".
// Labels follow the current locale (shared/i18n.js).
import { t, tx, currentLocale } from './i18n.js';

const WEEKDAYS = [tx('Chủ Nhật'), tx('Thứ Hai'), tx('Thứ Ba'), tx('Thứ Tư'), tx('Thứ Năm'), tx('Thứ Sáu'), tx('Thứ Bảy')];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const weekday = (d) => t(WEEKDAYS[d.getDay()]);
/** "12/12" (vi: day/month) or "Dec 12" (en). */
const dayMonth = (d) => (currentLocale() === 'en' ? `${MONTHS_EN[d.getMonth()].slice(0, 3)} ${d.getDate()}` : `${d.getDate()}/${d.getMonth() + 1}`);
const pad = (n) => String(n).padStart(2, '0');

export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayYmd = (now = new Date()) => ymd(now);

function parseDue(due) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(due ?? ''));
  if (!m) return null;
  return { date: new Date(+m[1], +m[2] - 1, +m[3]), time: m[4] ? `${m[4]}:${m[5]}` : '' };
}

/** Whole days from today to the due date (0 = today, 1 = tomorrow, -1 = yesterday). */
export function dueDays(due, now = new Date()) {
  const p = parseDue(due);
  if (!p) return null;
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((p.date - a) / 86400000);
}

/** "Hôm nay", "Hôm nay, 16:00", "Mai, 17:00", "Thứ Năm", "12/12", or "Chưa đặt hạn". */
export function dueLabel(due, now = new Date()) {
  const p = parseDue(due);
  if (!p) return t('Chưa đặt hạn');
  const d = dueDays(due, now);
  let day;
  if (d === 0) day = t('Hôm nay');
  else if (d === 1) day = t('Mai');
  else if (d === -1) day = t('Hôm qua');
  else if (d > 1 && d < 7) day = weekday(p.date);
  else day = dayMonth(p.date);
  return p.time ? `${day}, ${p.time}` : day;
}

/** "Thứ Ba, 8 tháng 12" / "Tuesday, December 8" */
export function longDate(now = new Date()) {
  if (currentLocale() === 'en') return `${weekday(now)}, ${MONTHS_EN[now.getMonth()]} ${now.getDate()}`;
  return `${weekday(now)}, ${now.getDate()} tháng ${now.getMonth() + 1}`;
}

/** "Vừa xong", "5 phút trước", "2 giờ trước", "Hôm qua", "Thứ Hai", "3/12". */
export function ago(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  const s = (now - d) / 1000;
  if (s < 90) return t('Vừa xong');
  if (s < 3600) return t('{n} phút trước', { n: Math.round(s / 60) });
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days === 0) return t('{n} giờ trước', { n: Math.round(s / 3600) });
  if (days === 1) return t('Hôm qua');
  if (days < 7) return weekday(d);
  return dayMonth(d);
}
