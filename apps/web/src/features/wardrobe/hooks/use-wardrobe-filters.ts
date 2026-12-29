import { ListItemsQuerySchema } from '@wearcircle/shared';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { z } from 'zod';
import type { ItemFilters } from '../api';

const { shape } = ListItemsQuerySchema;
// Anyone can type anything in the address. A filter that makes no sense counts as off.
const FiltersSchema = z.object({
  slot: shape.slot.catch(undefined),
  color: shape.color.catch(undefined),
  occasion: shape.occasion.catch(undefined),
  q: shape.q.catch(undefined),
  status: z.literal('archived').optional().catch(undefined),
});

function parseFilters(params: URLSearchParams): ItemFilters {
  const { slot, color, occasion, q, status } = FiltersSchema.parse(Object.fromEntries(params));
  return {
    ...(slot && { slot }),
    ...(color && { color }),
    ...(occasion && { occasion }),
    ...(q && { q }),
    ...(status && { status }),
  };
}

/** The filters live in the address, so reloading and coming back keep them. */
export function useWardrobeFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(params), [params]);
  // On a slow phone a second choice can come before the page has shown the first one
  const latest = useRef(params);
  useEffect(() => {
    latest.current = params;
  }, [params]);

  const show = useCallback(
    (next: URLSearchParams) => {
      latest.current = next;
      // Replaces the address: "Back" should leave the page, not undo filters one at a time
      setParams(next, { replace: true });
    },
    [setParams],
  );
  const setFilters = useCallback(
    (changes: ItemFilters) => {
      const next = new URLSearchParams(latest.current);
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      show(next);
    },
    [show],
  );
  const clearFilters = useCallback(() => {
    // The archive is a place, not a filter: clearing the filters does not leave it
    const status = latest.current.get('status');
    show(new URLSearchParams(status ? { status } : {}));
  }, [show]);

  return { filters, setFilters, clearFilters };
}
