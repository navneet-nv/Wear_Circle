import { Archive, Ellipsis, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ARCHIVE_PATH, DELETED_PATH } from '../navigation';

const PLACES = [
  { to: ARCHIVE_PATH, label: 'Archive', icon: Archive },
  { to: DELETED_PATH, label: 'Recently deleted', icon: Trash2 },
];

/** The two places for clothes that are not in the grid. */
export function WardrobeMenu({ className }: { className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" aria-label="More" className={className}>
          <Ellipsis aria-hidden className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 p-1.5">
        {PLACES.map(({ to, label, icon: Icon }) => (
          <DropdownMenuItem key={to} asChild className="min-h-11 gap-3 px-3 text-base">
            <Link to={to}>
              <Icon aria-hidden className="size-5" /> {label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
