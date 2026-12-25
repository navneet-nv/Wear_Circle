import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

const SLIDE_MS = 700;

/**
 * Slides the children of a list to their new places after they were reordered. Call the returned
 * function right before changing the order; it remembers where everything is.
 */
export function useSlide(listRef: RefObject<HTMLElement | null>, moving: boolean): () => void {
  const placesRef = useRef(new Map<Element, number>());

  // After every render, because any render can bring the new order. Without a call it does nothing.
  useLayoutEffect(() => {
    const places = placesRef.current;
    placesRef.current = new Map();
    places.forEach((left, child) => {
      const distance = left - child.getBoundingClientRect().left;
      if (!moving || distance === 0) return;
      child.animate([{ translate: `${distance}px 0` }, { translate: '0 0' }], {
        duration: SLIDE_MS,
        easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)',
      });
    });
  });

  return useCallback(() => {
    const children = [...(listRef.current?.children ?? [])];
    placesRef.current = new Map(
      children.map((child) => [child, child.getBoundingClientRect().left]),
    );
  }, [listRef]);
}
