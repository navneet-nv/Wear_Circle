import { useFormContext } from 'react-hook-form';
import { Textarea } from '@/components/ui/textarea';
import { useFieldMessage } from '../hooks/use-field-message';
import type { ItemFormValues } from '../item-form';
import { FormField } from './FormField';

export function DescriptionField() {
  const { register } = useFormContext<ItemFormValues>();
  const error = useFieldMessage('attributes.description');
  return (
    <FormField label="Description" error={error} className="sm:col-span-2">
      {(control) => (
        <Textarea
          {...control}
          {...register('attributes.description')}
          className="min-h-24 md:text-base"
        />
      )}
    </FormField>
  );
}
