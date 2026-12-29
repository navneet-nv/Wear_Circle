/** Loads a page from the start, so nothing of this one stays in memory. "Back" does not return. */
export function openFresh(address: string): void {
  window.location.replace(address);
}
