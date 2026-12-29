import { useMutation } from '@tanstack/react-query';
import { DataExportSchema, dateInIndia } from '@wearcircle/shared';
import { toast } from 'sonner';
import { useApiClient } from '@/lib/api-client-context';
import { saveFile } from '@/lib/save-file';

const TIMEOUT_MS = 60_000;

export function useExportData() {
  const api = useApiClient();
  return useMutation({
    mutationFn: () =>
      api.request('/me/export', { schema: DataExportSchema, timeoutMs: TIMEOUT_MS }),
    onSuccess: (data) => {
      const text = JSON.stringify(data, null, 2);
      saveFile(`wearcircle-${dateInIndia(new Date())}.json`, text, 'application/json');
      toast.success('Your data is in your downloads');
    },
    onError: (error) => toast.error(error.message),
  });
}
