/** Shown while a page's code is still downloading. */
export function PageLoading() {
  return (
    <div role="status" aria-label="Loading the page" className="grid min-h-dvh place-items-center">
      <span className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
}
