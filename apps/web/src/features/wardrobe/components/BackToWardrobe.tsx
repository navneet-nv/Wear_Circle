import { ChevronLeft } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { FROM_GRID, WARDROBE_PATH } from '../navigation';

/** Goes back to the same filters and the same place in the grid, if that is where we came from. */
export function BackToWardrobe() {
  const { state } = useLocation() as { state: unknown };
  const navigate = useNavigate();

  const goBack = (event: MouseEvent) => {
    const opensNewTab = event.ctrlKey || event.metaKey || event.shiftKey;
    if (state !== FROM_GRID || opensNewTab) return;
    event.preventDefault();
    void navigate(-1);
  };

  return (
    <Link
      to={WARDROBE_PATH}
      viewTransition
      onClick={goBack}
      className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full pr-3 pl-1 font-medium text-muted-foreground hover:text-foreground focus-visible:outline-3 focus-visible:outline-ring"
    >
      <ChevronLeft aria-hidden className="size-5" />
      <span className="pt-0.5">Wardrobe</span>
    </Link>
  );
}
