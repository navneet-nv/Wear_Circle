import { TIMES_OF_DAY } from '@wearcircle/shared';
import { useFormContext } from 'react-hook-form';
import { PillOptions } from '@/components/form/PillOptions';
import { Input } from '@/components/ui/input';
import { FormField } from '@/features/wardrobe/components/FormField';
import { toWords } from '@/features/wardrobe/labels';
import type { AskFormValues } from '../ask-form';

const TIMES = [
  { value: '', label: 'Any time' },
  ...TIMES_OF_DAY.map((value) => ({ value, label: toWords(value) })),
];
const SETTINGS = [
  { value: '', label: 'Not sure' },
  { value: 'indoor', label: 'Indoors' },
  { value: 'outdoor', label: 'Outdoors' },
  { value: 'mixed', label: 'Both' },
];

/** Everything here is optional. It helps when the sentence does not say it. */
export function DetailFields() {
  const { register, formState } = useFormContext<AskFormValues>();
  const { date, city } = formState.errors;
  return (
    <div className="space-y-6 rounded-3xl bg-secondary p-5 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Date" error={date?.message}>
          {(control) => (
            <Input
              type="date"
              {...control}
              {...register('date')}
              className="h-11 bg-background md:text-base"
            />
          )}
        </FormField>
        <FormField label="City" error={city?.message} hint="For the season there.">
          {(control) => (
            <Input
              autoComplete="address-level2"
              maxLength={80}
              {...control}
              {...register('city')}
              className="h-11 bg-background md:text-base"
            />
          )}
        </FormField>
      </div>
      <PillOptions type="radio" label="Time of day" options={TIMES} field={register('timeOfDay')} />
      <PillOptions type="radio" label="Where" options={SETTINGS} field={register('setting')} />
    </div>
  );
}
