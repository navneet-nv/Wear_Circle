import { WARDROBE_SECTIONS, type WardrobeSection } from '@wearcircle/shared';
import { useFormContext } from 'react-hook-form';
import { PillOptions } from '@/components/form/PillOptions';
import { Input } from '@/components/ui/input';
import { FormField } from '@/features/wardrobe/components/FormField';
import type { ProfileFormValues } from '../profile-form';

const SECTION_LABELS: Record<WardrobeSection, string> = {
  menswear: 'Menswear',
  womenswear: 'Womenswear',
  both: 'Both',
};
const SECTIONS = WARDROBE_SECTIONS.map((value) => ({ value, label: SECTION_LABELS[value] }));

export function AboutFields() {
  const { register, formState } = useFormContext<ProfileFormValues>();
  return (
    <>
      <FormField label="Your name" error={formState.errors.name?.message}>
        {(control) => (
          <Input
            autoComplete="given-name"
            maxLength={80}
            {...control}
            {...register('name')}
            className="h-11 md:text-base"
          />
        )}
      </FormField>
      <PillOptions
        type="radio"
        label="What do you mostly wear?"
        hint="It never limits what WearCircle suggests."
        options={SECTIONS}
        field={register('wardrobeSection')}
      />
    </>
  );
}
