import { OCCASION_TYPES, type OccasionType } from '@wearcircle/shared';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { toWords } from '../labels';

type Props = {
  selected: OccasionType | undefined;
  onSelect: (occasion: OccasionType | undefined) => void;
};

/** The browser's own list: on a phone it opens the picker people already know. */
export function OccasionSelect({ selected, onSelect }: Props) {
  return (
    <NativeSelect
      aria-label="Occasion"
      value={selected ?? ''}
      onChange={({ target }) => onSelect(OCCASION_TYPES.find((type) => type === target.value))}
      className="w-40 shrink-0 sm:w-52 [&>select]:h-11 [&>select]:text-base"
    >
      <NativeSelectOption value="">Any occasion</NativeSelectOption>
      {OCCASION_TYPES.map((type) => (
        <NativeSelectOption key={type} value={type}>
          {toWords(type)}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
