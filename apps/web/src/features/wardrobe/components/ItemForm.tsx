import { zodResolver } from '@hookform/resolvers/zod';
import {
  FITS,
  FORMALITY,
  OCCASION_TYPES,
  PATTERNS,
  SEASONS,
  type Item,
  type ItemAttributes,
  type UpdateItem,
} from '@wearcircle/shared';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useUpdateItem } from '../hooks/use-item-actions';
import {
  describeIssue,
  ItemFormSchema,
  toFormValues,
  toPatch,
  type ItemFormValues,
} from '../item-form';
import { toWords, WARMTH_LABELS } from '../labels';
import { ChoiceField } from './ChoiceField';
import { ColorsField } from './ColorsField';
import { DescriptionField } from './DescriptionField';
import { ItemActions } from './ItemActions';
import { KindFields } from './KindFields';
import { SaveBar } from './SaveBar';
import { SelectField } from './SelectField';
import { TextField } from './TextField';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

const inWords = (values: readonly string[]) =>
  values.map((value) => ({ value, label: toWords(value) }));
const FORMALITY_OPTIONS = Object.entries(FORMALITY).map(([value, name]) => ({
  value,
  label: toWords(name),
}));
const WARMTH_OPTIONS = WARMTH_LABELS.map((label, index) => ({ value: String(index + 1), label }));

const SECTION = 'grid gap-5 sm:grid-cols-2';

type Props = { item: Item; attributes: ItemAttributes };

/** Everything about an item, ready to edit. Nothing is saved until the user says so. */
export function ItemForm({ item, attributes }: Props) {
  const { purchase } = item;
  const latest = useMemo(() => toFormValues(attributes, purchase), [attributes, purchase]);
  // What the fields started from. Only differences from this are sent.
  const start = useRef(latest);
  const form = useForm<ItemFormValues, unknown, UpdateItem>({
    resolver: zodResolver(ItemFormSchema, { error: describeIssue }),
    defaultValues: latest,
  });
  const { reset, formState } = form;
  const { isDirty } = formState;
  const update = useUpdateItem(item);

  const startFrom = useCallback(
    (values: ItemFormValues) => {
      start.current = values;
      reset(values);
    },
    [reset],
  );

  // Follows changes from another device, but never while the user is typing here
  useEffect(() => {
    if (!isDirty) startFrom(latest);
  }, [latest, isDirty, startFrom]);

  const save = (checked: UpdateItem) => {
    const patch = toPatch(start.current, checked);
    if (!patch) return startFrom(latest);
    update.mutate(patch, {
      onSuccess: (saved) => {
        if (saved.attributes) startFrom(toFormValues(saved.attributes, saved.purchase));
        toast.success('Saved');
      },
    });
  };

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(save)(event)}
        className="space-y-9"
      >
        <div className={SECTION}>
          <TextField name="attributes.name" label="Name" className="sm:col-span-2" />
          <KindFields />
          <DescriptionField />
        </div>
        <ColorsField />
        <section aria-labelledby="item-look">
          <h2 id="item-look" className="display mb-4 text-3xl">
            Look
          </h2>
          <div className={SECTION}>
            <SelectField name="attributes.pattern" label="Pattern" options={inWords(PATTERNS)} />
            <SelectField
              name="attributes.fit"
              label="Fit"
              emptyLabel="Not sure"
              options={inWords(FITS)}
            />
            <TextField name="attributes.material" label="Material" placeholder="Cotton" />
            <TextField name="attributes.subcategory" label="Style of this type" />
            <TextField
              name="attributes.styleTags"
              label="Style words"
              hint="Separate them with commas."
              className="sm:col-span-2"
            />
          </div>
        </section>
        <section aria-labelledby="item-when" className="space-y-5">
          <h2 id="item-when" className="display text-3xl">
            When to wear it
          </h2>
          <div className={SECTION}>
            <SelectField
              name="attributes.formality"
              label="How dressy"
              options={FORMALITY_OPTIONS}
            />
            <SelectField name="attributes.warmth" label="How warm" options={WARMTH_OPTIONS} />
          </div>
          <ChoiceField name="attributes.seasons" label="Seasons" options={SEASONS} />
          <ChoiceField name="attributes.occasions" label="Occasions" options={OCCASION_TYPES} />
        </section>
        <section aria-labelledby="item-purchase">
          <h2 id="item-purchase" className="display mb-4 text-3xl">
            Purchase
          </h2>
          <div className={SECTION}>
            <TextField name="purchase.date" label="Bought on" type="date" />
            <TextField name="purchase.priceInr" label="Price in ₹" inputMode="decimal" />
            <TextField name="purchase.store" label="Shop" className="sm:col-span-2" />
          </div>
        </section>
        {isDirty && <SaveBar isSaving={update.isPending} onDiscard={() => startFrom(latest)} />}
      </form>
      <ItemActions item={item} name={attributes.name} hasChanges={isDirty} />
      <UnsavedChangesDialog hasChanges={isDirty} />
    </FormProvider>
  );
}
