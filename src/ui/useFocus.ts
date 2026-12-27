import { type RefObject, useEffect, useRef } from 'react';

/** Moves focus and the scroll position to the new page's heading when `page` changes. */
export function useFocusOnChange(page: unknown): void {
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page)
      return;
    shown.current = page;
    const target = document.querySelector<HTMLElement>('main h1') ?? document.querySelector('main');
    if (!target)
      return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    document.scrollingElement?.scrollTo?.(0, 0);
  }, [page]);
}

/** Catches keyboard focus when a move removes the button that had it. */
export function useFocusFallback(target: RefObject<HTMLElement | null>, moment: unknown): void {
  useEffect(() => {
    if (document.activeElement === document.body)
      target.current?.focus({ preventScroll: true });
  }, [target, moment]);
}
