import { ComingSoon } from '@/components/ComingSoon';
import { Garment } from '@/garments/Garment';

export function WardrobePage() {
  return (
    <ComingSoon
      title="Wardrobe"
      text="Not ready yet. Soon you will add photos of your clothes here."
    >
      <Garment name="shirt" color="#f4c9d6" trim="#ffffff" className="h-40 -rotate-6" />
      <Garment name="kurta" color="#d6186c" trim="#ffd35c" className="h-52" />
      <Garment name="anarkali" color="#12805a" trim="#f2c14e" className="h-44 rotate-6" />
    </ComingSoon>
  );
}
