// Line icons from the design (24×24, round caps). All decorative: aria-hidden.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number; sw?: number };
const base = (size = 17, sw = 1.8, rest: SVGProps<SVGSVGElement> = {}) => ({
  'aria-hidden': true as const, width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, ...rest,
});

export const IDesk = ({ size = 17, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>;
export const ISearch = ({ size = 18, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
export const ITarget = ({ size = 17, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></svg>;
export const IChat = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>;
export const IMic = ({ size = 18, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;
export const IPlus = ({ size = 18, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M12 5v14M5 12h14" /></svg>;
export const ICheck = ({ size = 14, sw = 3, ...r }: P) => <svg {...base(size, sw, r)}><path d="M5 12l4 4 10-10" /></svg>;
export const IPause = ({ size = 16, ...r }: P) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...r}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>;
export const IPlay = ({ size = 16, ...r }: P) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...r}><path d="M7 5l12 7-12 7z" /></svg>;
export const IStop = ({ size = 14, ...r }: P) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...r}><rect x="6" y="6" width="12" height="12" rx="2" /></svg>;
export const IArrowUR = ({ size = 13, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M7 17L17 7M8 7h9v9" /></svg>;
export const IArrowL = ({ size = 16, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
export const IArrowR = ({ size = 16, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const ILink = ({ size = 12, sw = 2.2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></svg>;
export const IPin = ({ size = 14, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M12 17v4M8 3h8l-1 6 3 3H6l3-3z" /></svg>;
export const IPen = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>;
export const IDock = ({ size = 18, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></svg>;
export const ICanvas = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><rect x="3" y="3" width="8" height="8" rx="1.5" /><circle cx="17" cy="17" r="4" /><path d="M14 4l6 3-6 3z" /><path d="M4 20c2-5 4 1 6-4" /></svg>;
export const IClose = ({ size = 18, sw = 2, ...r }: P) => <svg {...base(size, sw, r)}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const IGlobe = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>;
export const IFolder = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>;
export const IApp = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9l3 3-3 3M12.5 15H17" /></svg>;
export const ITask = ({ size = 18, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M8 12l3 3 5-6" /></svg>;
export const INote = ({ size = 18, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></svg>;
export const ISpeaker = ({ size = 18, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>;
export const IMute = ({ size = 18, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9l5 6M22 9l-5 6" /></svg>;
export const IBellOff = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M6 8a6 6 0 0 1 9.7-4.7M18 8c0 7 3 9 3 9H9M13.7 21a2 2 0 0 1-3.4 0M3 3l18 18" /></svg>;
export const IRain = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M7 15a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 8a3.5 3.5 0 0 1 0 7" /><path d="M9 18l-1 2M13 18l-1 2M17 18l-1 2" /></svg>;
export const ISliders = ({ size = 17, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>;
export const ITag = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></svg>;
export const ITrash = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
export const IGrip = ({ size = 14, ...r }: P) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...r}><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>;
export const IEye = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
export const IEyeOff = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
export const IResize = ({ size = 15, sw = 1.8, ...r }: P) => <svg {...base(size, sw, r)}><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>;

/** Mode icons for the mode switcher. */
export function ModeIcon({ mode, size = 17 }: { mode: string; size?: number }) {
  const b = base(size, 1.8);
  switch (mode) {
    case 'A': return <svg {...b}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9.5 4v16M15 4v16" /></svg>;
    case 'B': return <svg {...b}><rect x="3" y="3" width="11" height="7" rx="1.5" /><rect x="17" y="3" width="4" height="18" rx="1.5" /><rect x="3" y="13" width="5" height="8" rx="1.5" /><rect x="10" y="13" width="4" height="8" rx="1.5" /></svg>;
    case 'C': return <svg {...b}><rect x="3" y="6" width="18" height="7" rx="3.5" /><path d="M5 17h4M10.5 17h4M16 17h3" /></svg>;
    case 'D': return <svg {...b}><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></svg>;
    default: return <svg {...b}><rect x="3" y="4" width="10" height="10" rx="1.5" transform="rotate(-6 8 9)" /><rect x="11" y="10" width="10" height="10" rx="1.5" transform="rotate(5 16 15)" /></svg>;
  }
}

export function ShortcutIcon({ type, size = 17 }: { type: string; size?: number }) {
  if (type === 'folder') return <IFolder size={size} />;
  if (type === 'app') return <IApp size={size} />;
  return <IGlobe size={size} />;
}
