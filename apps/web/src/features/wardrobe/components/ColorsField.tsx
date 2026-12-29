import type { Color } from '@wearcircle/shared';
import { ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FieldDescription, FieldError, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { addColor, COLORS, makeMainColor, MAX_COLORS, removeColor } from '../colors';
import { useFieldMessage } from '../hooks/use-field-message';
import type { ItemFormValues } from '../item-form';

const LIST = 'attributes.colors';

/** The colours of an item, the main one first. Names matter: the colour filter looks at them. */
export function ColorsField() {
  const { control, register, getValues } = useFormContext<ItemFormValues>();
  const { fields, replace } = useFieldArray({ control, name: LIST });
  const error = useFieldMessage(LIST);
  const [isAdding, setIsAdding] = useState(false);

  // Read at the moment of the tap, so that text that was just typed is kept
  const change = (next: (colors: Color[]) => Color[]) => replace(next(getValues(LIST)));

  return (
    <FieldSet className="gap-2">
      <FieldLegend className="mb-2">Colours</FieldLegend>
      <ul className="space-y-2">
        {fields.map((field, index) => (
          <li key={field.id} className="flex items-center gap-2">
            <input
              type="color"
              aria-label={`Shade of colour ${index + 1}`}
              className="color-input size-11 shrink-0"
              {...register(`${LIST}.${index}.hex`)}
            />
            <Input
              aria-label={`Name of colour ${index + 1}`}
              autoComplete="off"
              className="h-11 md:text-base"
              {...register(`${LIST}.${index}.name`)}
            />
            {index === 0 ? (
              <span className="shrink-0 px-2 text-sm text-muted-foreground">Main</span>
            ) : (
              <Button
                type="button"
                variant="ghost"
                title="Make this the main colour"
                aria-label={`Make ${field.name} the main colour`}
                onClick={() => change((colors) => makeMainColor(colors, index))}
                className="size-11 rounded-full"
              >
                <ArrowUp aria-hidden className="size-5" />
              </Button>
            )}
            {fields.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                aria-label={`Remove ${field.name}`}
                onClick={() => change((colors) => removeColor(colors, index))}
                className="size-11 rounded-full"
              >
                <X aria-hidden className="size-5" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && <FieldError>{error}</FieldError>}
      {fields.length < MAX_COLORS && !isAdding && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => setIsAdding(true)}
          className="h-11 w-fit px-4"
        >
          <Plus aria-hidden /> Add a colour
        </Button>
      )}
      {isAdding && (
        <div className="space-y-2 rounded-2xl bg-secondary p-3">
          <FieldDescription>Pick the closest one. You can change it afterwards.</FieldDescription>
          <div role="group" aria-label="Colours to add" className="flex flex-wrap gap-1.5">
            {COLORS.map((color) => (
              <Button
                key={color.name}
                type="button"
                variant="ghost"
                aria-label={`Add ${color.name}`}
                onClick={() => {
                  change((colors) => addColor(colors, color));
                  setIsAdding(false);
                }}
                className="size-11 rounded-full p-0"
              >
                <span
                  aria-hidden
                  className="size-8 rounded-full border border-foreground/20"
                  style={{ background: color.hex }}
                />
              </Button>
            ))}
          </div>
        </div>
      )}
    </FieldSet>
  );
}
