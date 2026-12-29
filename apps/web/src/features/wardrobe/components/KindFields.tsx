import { CATEGORIES, SLOTS } from '@wearcircle/shared';
import { useFormContext, useWatch } from 'react-hook-form';
import type { ItemFormValues } from '../item-form';
import { SLOT_LABELS, toWords } from '../labels';
import { SelectField } from './SelectField';

const SLOT_OPTIONS = SLOTS.map((slot) => ({ value: slot, label: SLOT_LABELS[slot].one }));

/** Kind and type belong together: jeans cannot be footwear. */
export function KindFields() {
  const { control, setValue, formState } = useFormContext<ItemFormValues>();
  const slot = useWatch({ control, name: 'attributes.slot' });
  const saved = formState.defaultValues?.attributes;

  const chooseTypeAgain = (picked: string) => {
    const category = picked === saved?.slot ? (saved.category ?? '') : '';
    setValue('attributes.category', category, { shouldDirty: true });
  };

  return (
    <>
      <SelectField
        name="attributes.slot"
        label="Kind"
        options={SLOT_OPTIONS}
        onPick={chooseTypeAgain}
      />
      <SelectField
        name="attributes.category"
        label="Type"
        emptyLabel="Choose a type"
        options={CATEGORIES[slot].map((value) => ({ value, label: toWords(value) }))}
      />
    </>
  );
}
