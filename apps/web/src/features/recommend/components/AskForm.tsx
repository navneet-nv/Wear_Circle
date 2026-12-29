import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useMe } from '@/features/home/use-me';
import { hasDetails, type AskFormValues } from '../ask-form';
import { DetailFields } from './DetailFields';

const EXAMPLES = [
  'Friend’s brother’s wedding',
  'Family function at nani’s house',
  'College fest',
  'Party with friends',
  'Going home from hostel',
];
const PLACEHOLDER = 'Cousin’s wedding reception, evening, in a banquet hall';

type Props = {
  onSubmit: () => void;
  error: string | null;
  /** Whether the same question can work a moment later. */
  canRetry: boolean;
};

export function AskForm({ onSubmit, error, canRetry }: Props) {
  const { register, setValue, setFocus, getValues, formState } = useFormContext<AskFormValues>();
  const me = useMe();
  const textId = useId();
  const problem = formState.errors.text?.message;

  // Once open the details stay open, so nothing that was chosen is ever sent unseen
  const [showDetails, setShowDetails] = useState(() => hasDetails(getValues()));
  const openDetails = () => {
    const city = me.data?.profile.city;
    if (city && !getValues('city')) setValue('city', city);
    setShowDetails(true);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="max-w-2xl space-y-6"
    >
      <div className="space-y-3">
        <h1>
          <label htmlFor={textId} className="display block text-6xl sm:text-7xl">
            Where are you going?
          </label>
        </h1>
        <p id={`${textId}-hint`} className="text-lg text-muted-foreground">
          Say it in your own words, in English or Hinglish.
        </p>
        <Textarea
          id={textId}
          rows={3}
          maxLength={500}
          placeholder={PLACEHOLDER}
          aria-invalid={problem !== undefined}
          aria-describedby={problem ? `${textId}-problem` : `${textId}-hint`}
          {...register('text')}
          className="min-h-28 rounded-2xl px-4 py-3 text-lg md:text-lg"
        />
        {problem && (
          <p id={`${textId}-problem`} role="alert" className="text-destructive">
            {problem}
          </p>
        )}
      </div>

      {showDetails && <DetailFields />}
      {error && (
        <p role="alert" className="rounded-2xl bg-secondary px-4 py-3 font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        {!showDetails && (
          <Button
            type="button"
            variant="ghost"
            onClick={openDetails}
            className="-ml-3 h-11 rounded-full px-3 text-base sm:order-last sm:ml-0"
          >
            <ChevronDown aria-hidden className="size-5" /> More details
          </Button>
        )}
        <Button type="submit" size="lg" className="h-13 w-full rounded-full px-8 text-lg sm:w-auto">
          {canRetry ? 'Try again' : 'Get outfits'}
        </Button>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-medium text-muted-foreground">Or start from one of these</h2>
        <ul className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setValue('text', example, { shouldValidate: formState.isSubmitted });
                  setFocus('text');
                }}
                className="h-11 rounded-full px-4 text-base font-normal"
              >
                {example}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
