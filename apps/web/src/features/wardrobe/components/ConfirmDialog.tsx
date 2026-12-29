import { useRef, type ComponentProps, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Button } from '@/components/ui/button';

type Props = {
  /** The button that asks. For a question nobody pressed a button for, use `isOpen`. */
  trigger?: ReactNode;
  isOpen?: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: ComponentProps<typeof Button>['variant'];
  onConfirm: () => void;
  onCancel?: () => void;
  /** Where the keyboard goes after confirming, if that takes the trigger away. */
  focusAfterConfirm?: () => HTMLElement | null;
};

export function ConfirmDialog(props: Props) {
  const { trigger, isOpen, title, text, confirmLabel, cancelLabel = 'Cancel' } = props;
  const { confirmVariant = 'default', onConfirm, onCancel, focusAfterConfirm } = props;
  const isConfirmed = useRef(false);

  const returnFocus = (event: Event) => {
    const target = isConfirmed.current ? focusAfterConfirm?.() : null;
    isConfirmed.current = false;
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
  };

  return (
    <AlertDialog {...(isOpen !== undefined && { open: isOpen })}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent
        onEscapeKeyDown={onCancel}
        onCloseAutoFocus={returnFocus}
        className="rounded-3xl p-5"
      >
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="display text-3xl font-extrabold break-words">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-base text-pretty">{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="m-0 border-0 bg-transparent p-0">
          <AlertDialogCancel size="lg" onClick={onCancel}>
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            size="lg"
            variant={confirmVariant}
            onClick={() => {
              isConfirmed.current = true;
              onConfirm();
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
