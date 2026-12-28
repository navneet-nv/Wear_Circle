import { useId } from 'react';
import { useFormContext } from 'react-hook-form';
import { FieldError, FieldLegend, FieldSet } from '@/components/ui/field';
import { useFieldMessage } from '../hooks/use-field-message';
import type { ItemFormValues } from '../item-form';
import { toWords } from '../labels';

type Props = {
  name: 'attributes.seasons' | 'attributes.occasions';
  label: string;
  options: readonly string[];
};

/** Any number out of a few: checkboxes that look like pills. */
export function ChoiceField({ name, label, options }: Props) {
  const { register } = useFormContext<ItemFormValues>();
  const error = useFieldMessage(name);
  const errorId = useId();
  return (
    <FieldSet className="gap-2" aria-describedby={error ? errorId : undefined}>
      <FieldLegend className="mb-2">{label}</FieldLegend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center rounded-full border px-4 pt-0.5 transition-colors select-none hover:bg-muted has-checked:border-primary has-checked:bg-accent has-checked:font-medium has-checked:text-accent-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input type="checkbox" value={option} className="sr-only" {...register(name)} />
            {toWords(option)}
          </label>
        ))}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </FieldSet>
  );
}
