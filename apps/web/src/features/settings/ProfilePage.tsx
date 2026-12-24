import { ComingSoon } from '@/components/ComingSoon';
import { Garment } from '@/garments/Garment';

export function ProfilePage() {
  return (
    <ComingSoon title="Profile" text="Not ready yet. You will edit your style preferences here.">
      <Garment name="nehru" color="#7c1030" trim="#eab84f" className="h-48 -rotate-3" />
      <Garment name="juttis" color="#e2b13c" trim="#c2185b" className="h-28 rotate-6" />
    </ComingSoon>
  );
}
