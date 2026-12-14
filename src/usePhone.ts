// Phone layout (≤ 640 px wide): the mode switcher becomes a bottom tab bar, header buttons shrink to icons,
// the freeform desk stacks its cards. CSS handles the rest (ui/src/styles.css, "phones").
import { useSyncExternalStore } from 'react';

export const PHONE_QUERY = '(max-width: 640px)';
const mq = typeof window !== 'undefined' ? window.matchMedia(PHONE_QUERY) : null;
const subscribe = (f: () => void) => { mq?.addEventListener('change', f); return () => mq?.removeEventListener('change', f); };

/** Wide enough to dock the assistant beside the desk; narrower screens keep it floating. */
const wide = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1000px)') : null;
const subscribeWide = (f: () => void) => { wide?.addEventListener('change', f); return () => wide?.removeEventListener('change', f); };
export const useCanDock = () => useSyncExternalStore(subscribeWide, () => !!wide?.matches, () => false);

export const isPhone = () => !!mq?.matches;
export const usePhone = () => useSyncExternalStore(subscribe, isPhone, () => false);
