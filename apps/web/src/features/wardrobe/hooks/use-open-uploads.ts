import { createContext, use } from 'react';

export const OpenUploadsContext = createContext<(() => void) | null>(null);

/** Opens the panel for adding photos. */
export function useOpenUploads(): () => void {
  const open = use(OpenUploadsContext);
  if (!open) throw new Error('useOpenUploads must be used inside UploadProvider');
  return open;
}
