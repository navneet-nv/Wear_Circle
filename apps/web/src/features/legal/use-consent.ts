import { CURRENT_POLICY, hasAgreed, type Me, type UpdateMe } from '@wearcircle/shared';
import { useRef, useState } from 'react';

/** The state of the consent box, wherever it is shown. Not needed by who has agreed already. */
export function useConsent(me: Me) {
  const isNeeded = !hasAgreed(me);
  const [isChecked, setIsChecked] = useState(false);
  const [error, setError] = useState<string>();
  const ref = useRef<HTMLInputElement>(null);

  return {
    isNeeded,
    field: {
      ref,
      isChecked,
      error,
      onChange: (next: boolean) => {
        setIsChecked(next);
        setError(undefined);
      },
    },
    /** What to save, or null when the box still has to be ticked. Then it says so. */
    take(): Pick<UpdateMe, 'consent'> | null {
      if (!isNeeded) return {};
      if (isChecked) return { consent: { policyVersion: CURRENT_POLICY } };
      setError('Please agree first. WearCircle cannot work without your photos and texts.');
      ref.current?.focus();
      return null;
    },
  };
}
