import { useController, type FieldPathByValue } from 'react-hook-form';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useFieldMessage } from '../hooks/use-field-message';
import type { ItemFormValues } from '../item-form';
import { FormField } from './FormField';

type Props = {
  name: FieldPathByValue<ItemFormValues, string>;
  label: string;
  options: { value: string; label: string }[];
  /** What it says while nothing is chosen. Leave it out if something always is. */
  emptyLabel?: string;
  onPick?: (value: string) => void;
};

/** Controlled, because the options of one field can depend on the choice in another. */
export function SelectField({ name, label, options, emptyLabel, onPick }: Props) {
  const { field } = useController<ItemFormValues, typeof name>({ name });
  const error = useFieldMessage(name);
  return (
    <FormField label={label} error={error}>
      {(control) => (
        <NativeSelect
          {...control}
          {...field}
          onChange={(event) => {
            field.onChange(event);
            onPick?.(event.target.value);
          }}
          className="w-full [&>select]:h-11 [&>select]:text-base"
        >
          {emptyLabel !== undefined && (
            <NativeSelectOption value="">{emptyLabel}</NativeSelectOption>
          )}
          {options.map(({ value, label: text }) => (
            <NativeSelectOption key={value} value={value}>
              {text}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </FormField>
  );
}
