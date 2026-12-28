import type { LucideIcon } from 'lucide-react';
import { useRef, type ChangeEvent, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  label: string;
  icon: LucideIcon;
  variant: ComponentProps<typeof Button>['variant'];
  /** The camera takes one photo at a time; the gallery gives many. */
  from: 'camera' | 'gallery';
  /** Smaller, to leave room for the list of photos. */
  isCompact: boolean;
  onPick: (files: File[]) => void;
};

export function PhotoPicker({ label, icon: Icon, variant, from, isCompact, onPick }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const files = [...(target.files ?? [])];
    // Otherwise choosing the same photo again would do nothing
    target.value = '';
    if (files.length > 0) onPick(files);
  };

  return (
    <>
      <Button
        size="lg"
        variant={variant}
        onClick={() => inputRef.current?.click()}
        className={cn('flex-1 rounded-2xl', isCompact ? 'h-12 px-2' : 'h-14 text-base')}
      >
        <Icon aria-hidden className="size-5" /> {label}
      </Button>
      <input
        ref={inputRef}
        hidden
        type="file"
        aria-label={label}
        // Windows does not count HEIC, the format of iPhone photos, as an image
        accept="image/*,.heic,.heif"
        multiple={from === 'gallery'}
        {...(from === 'camera' && { capture: 'environment' })}
        onChange={handleChange}
      />
    </>
  );
}
