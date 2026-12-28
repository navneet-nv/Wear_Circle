import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useApiClient } from '@/lib/api-client-context';
import { deleteItem, reanalyseItem, restoreItem } from '../api';
import { refreshLists, removeItem, replaceItem } from '../item-cache';

const showError = (error: Error) => toast.error(error.message);

export function useReanalyseItem() {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reanalyseItem(api, id),
    onSuccess: (item) => replaceItem(client, item),
    onError: showError,
  });
}

export function useDeleteItem() {
  const api = useApiClient();
  const client = useQueryClient();
  const restore = useMutation({
    mutationFn: (id: string) => restoreItem(api, id),
    onSuccess: () => refreshLists(client),
    onError: showError,
  });
  return useMutation({
    mutationFn: (id: string) => deleteItem(api, id),
    onSuccess: (_, id) => {
      removeItem(client, id);
      toast('Photo deleted', { action: { label: 'Undo', onClick: () => restore.mutate(id) } });
    },
    onError: showError,
  });
}
