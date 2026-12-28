import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useApiClient } from '@/lib/api-client-context';
import { uploadPhoto } from '@/lib/upload';
import { OpenUploadsContext } from '../hooks/use-open-uploads';
import { addItem } from '../item-cache';
import { createUploadQueue } from '../upload-queue';
import { UploadTray } from './UploadTray';

/** Sits above the pages, so photos keep uploading while the user looks around the app. */
export function UploadProvider({ children }: { children: ReactNode }) {
  const api = useApiClient();
  const client = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [queue] = useState(() =>
    createUploadQueue({
      upload: (file, options) => uploadPhoto(file, { api, ...options }),
      onAdded: (item) => addItem(client, item),
    }),
  );
  const open = useCallback(() => setIsOpen(true), []);

  // Signing out removes this component: nothing may be saved after that
  useEffect(() => () => queue.clear(), [queue]);

  return (
    <OpenUploadsContext value={open}>
      {children}
      <UploadTray queue={queue} isOpen={isOpen} onOpen={open} onClose={() => setIsOpen(false)} />
    </OpenUploadsContext>
  );
}
