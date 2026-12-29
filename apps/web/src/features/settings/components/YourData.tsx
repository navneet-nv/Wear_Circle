import { Download } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useExportData } from '../hooks/use-export-data';
import { DeleteAccountDialog } from './DeleteAccountDialog';

/** Works even when the rest of the profile could not be loaded. */
export function YourData() {
  const download = useExportData();
  return (
    <section aria-labelledby="your-data" className="space-y-4 border-t pt-6">
      <h2 id="your-data" className="display text-4xl">
        Your data
      </h2>
      <p className="text-muted-foreground">
        The download is one file with your profile, clothes, questions, outfits and history. Photos
        are in it as links. What we do with your data is on the{' '}
        <Link to="/privacy" className="font-medium text-foreground underline underline-offset-4">
          privacy page
        </Link>
        .
      </p>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          size="lg"
          disabled={download.isPending}
          onClick={() => download.mutate()}
          className="rounded-full px-5 text-base"
        >
          <Download aria-hidden className="size-5" />
          {download.isPending ? 'Getting your data…' : 'Download my data'}
        </Button>
        <DeleteAccountDialog />
      </div>
    </section>
  );
}
