import type { ReactNode } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { FieldDescription, FieldLegend, FieldSet } from '@/components/ui/field';

export type PillOption = { value: string; label: string; icon?: ReactNode };

type Props = {
  /** One out of a few, or any number of them. */
  type: 'radio' | 'checkbox';
  label: string;
  hint?: string;
  options: readonly PillOption[];
  /** What `register(name)` returned. */
  field: UseFormRegisterReturn;
};

/** Radio buttons or checkboxes that look like pills. */
export function PillOptions({ type, label, hint, options, field }: Props) {
  return (
    <FieldSet className="gap-2">
      <FieldLegend className="mb-1">{label}</FieldLegend>
      {hint && <FieldDescription className="mb-1">{hint}</FieldDescription>}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 pt-0.5 transition-colors select-none hover:bg-muted has-checked:border-primary has-checked:bg-accent has-checked:font-medium has-checked:text-accent-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input type={type} value={option.value} className="sr-only" {...field} />
            {option.icon}
            {option.label}
          </label>
        ))}
      </div>
    </FieldSet>
  );
}
