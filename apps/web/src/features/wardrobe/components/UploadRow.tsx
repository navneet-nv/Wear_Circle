import { Check, ImageOff, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { Upload, UploadState } from '../upload-queue';

function describe(state: UploadState): string {
  switch (state.step) {
    case 'waiting':
      return 'Waiting';
    case 'compressing':
      return 'Getting ready';
    case 'uploading':
      return `Uploading, ${state.percent}%`;
    case 'saving':
      return 'Saving';
    case 'analysing':
      return 'Added';
    case 'failed':
      return state.message;
  }
}

type Props = {
  upload: Upload;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
};

export function UploadRow({ upload, onRetry, onRemove }: Props) {
  const { id, file, previewUrl, state } = upload;
  // Most browsers cannot show HEIC photos, although uploading them works
  const [hasPreview, setHasPreview] = useState(true);
  const hasFailed = state.step === 'failed';
  // Once it is being saved it may already be in the wardrobe, and cancelling would not undo that
  const canCancel = ['waiting', 'compressing', 'uploading'].includes(state.step);

  return (
    <li className="flex items-center gap-3 py-2">
      <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-muted-foreground">
        {hasPreview ? (
          <img
            src={previewUrl}
            alt=""
            decoding="async"
            className="size-full object-cover"
            onError={() => setHasPreview(false)}
          />
        ) : (
          <ImageOff aria-hidden className="size-5" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{file.name}</p>
        <p
          className={cn(
            'text-sm leading-snug',
            hasFailed ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {describe(state)}
        </p>
        {state.step === 'uploading' && (
          <Progress
            value={state.percent}
            aria-label={`Uploading ${file.name}`}
            className="mt-1.5 h-1.5"
          />
        )}
      </div>
      {state.step === 'analysing' && (
        <span className="grid size-11 shrink-0 place-items-center text-primary">
          <Check aria-hidden className="size-5" />
        </span>
      )}
      {hasFailed && state.canRetry && (
        <Button
          variant="secondary"
          aria-label={`Try ${file.name} again`}
          onClick={() => onRetry(id)}
          className="size-11 rounded-full"
        >
          <RotateCcw aria-hidden className="size-5" />
        </Button>
      )}
      {(hasFailed || canCancel) && (
        <Button
          variant="ghost"
          aria-label={hasFailed ? `Remove ${file.name}` : `Cancel ${file.name}`}
          onClick={() => onRemove(id)}
          className="size-11 rounded-full"
        >
          <X aria-hidden className="size-5" />
        </Button>
      )}
    </li>
  );
}
