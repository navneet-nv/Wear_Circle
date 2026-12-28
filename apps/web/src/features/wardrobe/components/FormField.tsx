import { useId, type ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';

type ControlProps = {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
};

type Props = {
  label: string;
  hint?: string | undefined;
  error: string | undefined;
  className?: string | undefined;
  /** Gets what ties the input to its label and its error message. */
  children: (control: ControlProps) => ReactNode;
};

export function FormField({ label, hint, error, className, children }: Props) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;

  return (
    <Field data-invalid={error !== undefined} className={className}>
      <FieldLabel htmlFor={id} className="text-base">
        {label}
      </FieldLabel>
      {children({
        id,
        'aria-invalid': error !== undefined,
        'aria-describedby': note ? noteId : undefined,
      })}
      {error && <FieldError id={noteId}>{error}</FieldError>}
      {!error && hint && <FieldDescription id={noteId}>{hint}</FieldDescription>}
    </Field>
  );
}
