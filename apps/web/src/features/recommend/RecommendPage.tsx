import { ComingSoon } from '@/components/ComingSoon';
import { Garment } from '@/garments/Garment';

export function RecommendPage() {
  return (
    <ComingSoon
      title="Get an outfit"
      text="Not ready yet. Soon you will describe an occasion here and get outfits."
    >
      <Garment name="blazer" color="#24335f" className="h-48 -rotate-3" />
      <Garment name="trousers" color="#3b3f4a" className="h-48 rotate-3" />
      <Garment name="oxfords" color="#6b3a22" trim="#c08a5e" className="h-24" />
    </ComingSoon>
  );
}
