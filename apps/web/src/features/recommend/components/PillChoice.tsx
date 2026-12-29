import { useFormContext } from 'react-hook-form';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import type { AskFormValues } from '../ask-form';

type Props = {
  name: 'timeOfDay' | 'setting';
  label: string;
  /** The first one stands for "not chosen" and has an empty value. */
  options: readonly { value: string; label: string }[];
};

/** One out of a few: radio buttons that look like pills. */
export function PillChoice({ name, label, options }: Props) {
  const { register } = useFormContext<AskFormValues>();
  return (
    <FieldSet className="gap-2">
      <FieldLegend className="mb-2">{label}</FieldLegend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center rounded-full border px-4 pt-0.5 transition-colors select-none hover:bg-muted has-checked:border-primary has-checked:bg-accent has-checked:font-medium has-checked:text-accent-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input type="radio" value={option.value} className="sr-only" {...register(name)} />
            {option.label}
          </label>
        ))}
      </div>
    </FieldSet>
  );
}
