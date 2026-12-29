import { zodResolver } from '@hookform/resolvers/zod';
import type { Me, UpdateMe } from '@wearcircle/shared';
import { FormProvider, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/features/home/use-me';
import { AboutFields } from '../components/AboutFields';
import { StyleFields } from '../components/StyleFields';
import { YourData } from '../components/YourData';
import { useUpdateMe } from '../hooks/use-update-me';
import {
  describeProfileIssue,
  ProfileFormSchema,
  toProfileValues,
  type ProfileFormValues,
} from '../profile-form';

export function ProfilePage() {
  const me = useMe();
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="display text-6xl sm:text-7xl">Profile</h1>
      {me.isPending ? (
        <div role="status" aria-label="Loading your profile" className="space-y-5">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
        </div>
      ) : me.data ? (
        <ProfileForm me={me.data} />
      ) : (
        <div role="alert" className="space-y-4">
          <p>{me.error.message}</p>
          <Button size="lg" disabled={me.isFetching} onClick={() => void me.refetch()}>
            Try again
          </Button>
        </div>
      )}
      <YourData />
    </div>
  );
}

function ProfileForm({ me }: { me: Me }) {
  const update = useUpdateMe();
  const form = useForm<ProfileFormValues, unknown, UpdateMe>({
    resolver: zodResolver(ProfileFormSchema, { error: describeProfileIssue }),
    defaultValues: toProfileValues(me),
  });
  const save = (patch: UpdateMe) =>
    update.mutate(patch, {
      onSuccess: (saved) => {
        form.reset(toProfileValues(saved));
        toast.success('Saved');
      },
    });
  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(save)(event)}
        className="space-y-7"
      >
        <AboutFields />
        <StyleFields />
        <Button
          type="submit"
          size="lg"
          disabled={update.isPending || !form.formState.isDirty}
          className="h-12 w-full rounded-full px-8 text-lg sm:w-auto"
        >
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        <p className="text-muted-foreground">Signed in as {me.email}</p>
      </form>
    </FormProvider>
  );
}
