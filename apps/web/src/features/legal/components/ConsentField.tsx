import { useId, type Ref } from 'react';
import { FieldError } from '@/components/ui/field';

type Props = {
  ref?: Ref<HTMLInputElement>;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  error: string | undefined;
};

const LINK = 'font-medium underline underline-offset-4';

/** Never ticked in advance: only a choice somebody makes is consent. */
export function ConsentField({ ref, isChecked, onChange, error }: Props) {
  const errorId = useId();
  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border p-4 leading-snug transition-colors has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
        <input
          ref={ref}
          type="checkbox"
          checked={isChecked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error !== undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
        />
        {/* In a new tab, so that nothing typed here gets lost */}
        <span>
          I am 18 or older. I agree to the{' '}
          <a href="/privacy" target="_blank" className={LINK}>
            privacy policy
          </a>{' '}
          and the{' '}
          <a href="/terms" target="_blank" className={LINK}>
            terms
          </a>
          , and that WearCircle uses my photos and texts to suggest outfits to me.
        </span>
      </label>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
