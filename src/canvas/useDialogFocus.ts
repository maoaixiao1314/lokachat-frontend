import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function useDialogFocus(open: boolean, containerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const container = containerRef.current;

    const focusTimer = window.setTimeout(() => {
      const target = containerRef.current;
      if (!target) return;
      const preferred = target.querySelector<HTMLElement>('[data-autofocus]:not([disabled])');
      if (preferred && preferred.offsetParent !== null) {
        preferred.focus({ preventScroll: true });
        return;
      }
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const target = containerRef.current || container;
      if (!target) return;
      const focusables = Array.from(target.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null,
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          document.activeElement === target ||
          !target.contains(document.activeElement)
        ) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !target.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (prevActive && typeof prevActive.focus === 'function' && document.contains(prevActive)) {
        prevActive.focus({ preventScroll: true });
      }
    };
  }, [open, containerRef]);
}
