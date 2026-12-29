import { useFormContext } from 'react-hook-form';
import { PillOptions } from '@/components/form/PillOptions';
import { Input } from '@/components/ui/input';
import { COLORS } from '@/features/wardrobe/colors';
import { FormField } from '@/features/wardrobe/components/FormField';
import { toWords } from '@/features/wardrobe/labels';
import type { ProfileFormValues } from '../profile-form';

const STYLES = [
  'traditional',
  'minimal',
  'streetwear',
  'formal',
  'colourful',
  'indo-western',
  'comfortable',
  'vintage',
];

/** The usual choices, and whatever else was stored before. Nothing gets lost by saving. */
const withStored = (usual: string[], stored: string[]) => [...new Set([...usual, ...stored])];

export function StyleFields() {
  const { register, formState } = useFormContext<ProfileFormValues>();
  const stored = formState.defaultValues;
  const known = (values: (string | undefined)[] = []) =>
    values.filter((value) => value !== undefined);
  const colors = withStored(
    COLORS.map(({ name }) => name),
    known(stored?.avoidColors),
  );
  return (
    <>
      <FormField
        label="Your city"
        hint="For the season there. You can leave it empty."
        error={formState.errors.city?.message}
      >
        {(control) => (
          <Input
            autoComplete="address-level2"
            maxLength={80}
            {...control}
            {...register('city')}
            className="h-11 md:text-base"
          />
        )}
      </FormField>
      <PillOptions
        type="checkbox"
        label="Your style"
        hint="Our AI stylist keeps it in mind."
        options={withStored(STYLES, known(stored?.stylePrefs)).map((value) => ({
          value,
          label: toWords(value),
        }))}
        field={register('stylePrefs')}
      />
      <PillOptions
        type="checkbox"
        label="Colours you never want to wear"
        hint="Clothes in these colours are not suggested."
        options={colors.map((value) => ({
          value,
          label: toWords(value),
          icon: (
            <span
              aria-hidden
              className="-ml-1 size-5 rounded-full border border-foreground/20"
              style={{
                background: COLORS.find(({ name }) => name === value)?.hex ?? 'transparent',
              }}
            />
          ),
        }))}
        field={register('avoidColors')}
      />
    </>
  );
}
