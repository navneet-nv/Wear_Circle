import { Garment } from '@/garments/Garment';

export function WearStep() {
  return (
    <li className="step step-wear">
      <div className="step-words">
        <h3 className="display">Wear</h3>
        <p>
          Get three complete outfits, each with a reason. Only things you own, and it remembers what
          you wore last week.
        </p>
      </div>
      <div className="step-picture" aria-hidden>
        <div className="outfits">
          <div className="outfit">
            <Garment name="shirt" color="#ffffff" trim="#dfe8f2" />
            <Garment name="trousers" color="#3b3f4a" />
            <Garment name="oxfords" color="#6b3a22" trim="#c08a5e" />
          </div>
          <div className="outfit">
            <Garment name="tee" color="#fbf6ec" trim="#e4483a" />
            <Garment name="jeans" color="#3c5f9e" trim="#f08a3c" />
            <Garment name="sneakers" color="#ffffff" trim="#e4483a" />
          </div>
          <div className="outfit">
            <Garment name="kurta" color="#23306b" trim="#eab84f" />
            <Garment name="churidar" color="#fdf8ee" trim="#d8c49f" />
            <Garment name="juttis" color="#c2185b" trim="#ffd35c" />
          </div>
        </div>
      </div>
    </li>
  );
}
