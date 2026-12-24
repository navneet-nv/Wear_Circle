import { ComingSoon } from '@/components/ComingSoon';
import { Garment } from '@/garments/Garment';

export function HistoryPage() {
  return (
    <ComingSoon title="History" text="Not ready yet. Your past outfits will appear here.">
      <Garment name="tee" color="#c9dc57" trim="#14693f" className="h-36 -rotate-6" />
      <Garment name="jeans" color="#3c5f9e" trim="#f08a3c" className="h-48" />
      <Garment name="sneakers" color="#ffffff" trim="#e4483a" className="h-24 rotate-6" />
    </ComingSoon>
  );
}
