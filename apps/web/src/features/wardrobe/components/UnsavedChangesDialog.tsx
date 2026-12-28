import { useBlocker } from 'react-router';
import { useLeaveWarning } from '../hooks/use-leave-warning';
import { AFTER_DELETE } from '../navigation';
import { ConfirmDialog } from './ConfirmDialog';

/** Asks before edits are lost, whichever way the user leaves the page. */
export function UnsavedChangesDialog({ hasChanges }: { hasChanges: boolean }) {
  useLeaveWarning(hasChanges);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasChanges &&
      nextLocation.state !== AFTER_DELETE &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  return (
    <ConfirmDialog
      isOpen={blocker.state === 'blocked'}
      title="Leave without saving?"
      text="Your changes to this item are not saved yet."
      cancelLabel="Keep editing"
      confirmLabel="Discard changes"
      confirmVariant="destructive"
      onCancel={() => blocker.reset?.()}
      onConfirm={() => blocker.proceed?.()}
    />
  );
}
