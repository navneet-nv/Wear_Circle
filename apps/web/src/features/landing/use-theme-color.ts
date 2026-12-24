import { useEffect } from 'react';

/** Dyes the browser's own address bar (Chrome on Android) to match the page. */
export function useThemeColor(color: string): void {
  useEffect(() => {
    const tags = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = tags.map((tag) => tag.content);
    tags.forEach((tag) => (tag.content = color));
    return () => tags.forEach((tag, index) => (tag.content = before[index] ?? tag.content));
  }, [color]);
}
