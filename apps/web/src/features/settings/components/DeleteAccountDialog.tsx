import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/features/wardrobe/components/FormField';
import { useDeleteAccount } from '../hooks/use-delete-account';

const WORD = 'DELETE';

/** The only thing in WearCircle that cannot be undone, so it takes more than one tap. */
export function DeleteAccountDialog() {
  const [typed, setTyped] = useState('');
  const deletion = useDeleteAccount();
  // Phones like to change capitals and add a space
  const isConfirmed = typed.trim().toUpperCase() === WORD;

  return (
    <AlertDialog onOpenChange={() => setTyped('')}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" size="lg" className="rounded-full px-5 text-base">
          Delete my account
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-3xl p-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (isConfirmed && !deletion.isPending) deletion.mutate();
          }}
          className="space-y-5"
        >
          <AlertDialogHeader className="place-items-start text-left">
            <AlertDialogTitle className="display text-3xl font-extrabold">
              Delete your account?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base text-pretty">
              Your photos, clothes, outfits and history are removed for good. Nobody can bring them
              back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormField label={`Type ${WORD} to confirm`} error={undefined}>
            {(control) => (
              <Input
                {...control}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="h-11 md:text-base"
              />
            )}
          </FormField>
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialogCancel size="lg" disabled={deletion.isPending}>
              Keep my account
            </AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              size="lg"
              disabled={!isConfirmed || deletion.isPending}
            >
              {deletion.isPending ? 'Deleting…' : 'Delete everything'}
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
