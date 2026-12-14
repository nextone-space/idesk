// Modal dialogs (WCAG 2.1.2, 2.4.3): focus goes into the dialog, Tab / Shift+Tab cycle inside it, and when it closes
// focus returns to what was focused before (the button that opened it). Dialogs can stack (the link editor over the
// task dialog): only the top one keeps focus.
import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
const stack: object[] = [];

/** The visible, focusable elements of `root`, in Tab order. */
export function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'));
}

/**
 * Keep keyboard focus inside `ref` while the component is mounted.
 * initial: focus the first focusable element when nothing inside has focus yet (autoFocus inputs win).
 * restore: give focus back to the element that had it before, if it is still on the page.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, { initial = true, restore = true, active = true } = {}) {
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const token = {};
    stack.push(token);
    const before = document.activeElement as HTMLElement | null;
    // After the dialog's own effects (autoFocus, a chosen first field).
    const first = window.setTimeout(() => {
      if (initial && !root.contains(document.activeElement)) (focusables(root)[0] ?? root).focus();
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || stack[stack.length - 1] !== token) return;
      const list = focusables(root);
      if (!list.length) { e.preventDefault(); root.focus(); return; }
      const a = document.activeElement;
      const i = list.indexOf(a as HTMLElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === list.length - 1)) { e.preventDefault(); list[0].focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(first);
      document.removeEventListener('keydown', onKey, true);
      const at = stack.indexOf(token);
      if (at >= 0) stack.splice(at, 1);
      if (restore && before && before !== document.body && document.contains(before)) {
        // The next frame: the dialog is gone and the opener is interactive again.
        window.setTimeout(() => { if (!document.activeElement || document.activeElement === document.body || !document.contains(document.activeElement)) before.focus(); }, 0);
      }
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}
