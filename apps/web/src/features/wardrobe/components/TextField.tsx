import type { ComponentProps } from 'react';
import { useFormContext, type FieldPathByValue } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { useFieldMessage } from '../hooks/use-field-message';
import type { ItemFormValues } from '../item-form';
import { FormField } from './FormField';

type Props = {
  name: FieldPathByValue<ItemFormValues, string>;
  label: string;
  hint?: string;
  className?: string;
} & Pick<ComponentProps<'input'>, 'type' | 'inputMode' | 'max' | 'placeholder'>;

export function TextField({ name, label, hint, className, ...input }: Props) {
  const { register } = useFormContext<ItemFormValues>();
  const error = useFieldMessage(name);
  return (
    <FormField label={label} hint={hint} error={error} className={className}>
      {(control) => (
        <Input
          autoComplete="off"
          {...input}
          {...control}
          {...register(name)}
          className="h-11 md:text-base"
        />
      )}
    </FormField>
  );
}
