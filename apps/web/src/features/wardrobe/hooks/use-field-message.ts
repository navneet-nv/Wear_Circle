import { useFormContext, type FieldPath } from 'react-hook-form';
import type { ItemFormValues } from '../item-form';

/** A field that holds a list has one error per entry. The first one is enough to show. */
function firstMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('message' in error && typeof error.message === 'string') return error.message;
  for (const entry of Object.values(error)) {
    const message = firstMessage(entry);
    if (message) return message;
  }
  return undefined;
}

export function useFieldMessage(name: FieldPath<ItemFormValues>): string | undefined {
  const { getFieldState, formState } = useFormContext<ItemFormValues>();
  return firstMessage(getFieldState(name, formState).error);
}
