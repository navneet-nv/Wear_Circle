import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Item, UpdateItem } from '@wearcircle/shared';
import { toast } from 'sonner';
import { useApiClient } from '@/lib/api-client-context';
import { deleteItem, itemKeys, reanalyseItem, restoreItem, updateItem } from '../api';
import {
  refreshAfterMove,
  refreshFilteredLists,
  removeDeletedItem,
  removeItem,
  replaceItem,
} from '../item-cache';
import { applyPatch } from '../item-form';

const showError = (error: Error) => toast.error(error.message);

export function useReanalyseItem() {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: { id: string; replaceEdits: boolean }) => reanalyseItem(api, request),
    onSuccess: (item) => replaceItem(client, item),
    onError: showError,
  });
}

/** Shows the change at once, and takes it back if saving fails. */
export function useUpdateItem(item: Item) {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdateItem) => updateItem(api, item.id, patch),
    onMutate: async (patch) => {
      // An answer that is on its way would bring the old version back
      await client.cancelQueries({ queryKey: itemKeys.detail(item.id) });
      replaceItem(client, applyPatch(item, patch));
      return item;
    },
    onError: (error, _patch, before) => {
      if (before) replaceItem(client, before);
      showError(error);
    },
    onSuccess: (saved, { archived }) => {
      replaceItem(client, saved);
      if (archived === undefined) return refreshFilteredLists(client);
      removeItem(client, saved.id);
      refreshAfterMove(client);
    },
  });
}

export function useRestoreItem() {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => restoreItem(api, id),
    onSuccess: (item) => {
      removeDeletedItem(client, item.id);
      refreshAfterMove(client);
      toast.success('Back in your wardrobe');
    },
    onError: showError,
  });
}

export function useDeleteItem() {
  const api = useApiClient();
  const client = useQueryClient();
  const restore = useRestoreItem();
  return useMutation({
    mutationFn: (id: string) => deleteItem(api, id),
    onSuccess: (_, id) => {
      removeItem(client, id);
      refreshAfterMove(client);
      // Its page is still on screen for a moment, so this only marks it as out of date
      void client.invalidateQueries({ queryKey: itemKeys.detail(id), refetchType: 'none' });
      toast('Item deleted', { action: { label: 'Undo', onClick: () => restore.mutate(id) } });
    },
    onError: showError,
  });
}
