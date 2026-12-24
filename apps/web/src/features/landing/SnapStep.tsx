import { Garment } from '@/garments/Garment';

const TAGS = ['Kurta', 'Rani pink', 'Cotton', 'Dressy: 4 of 5', 'Haldi, Diwali'];

export function SnapStep() {
  return (
    <li className="step step-snap">
      <div className="step-words">
        <h3 className="display">Snap</h3>
        <p>
          Take a photo of anything you own. WearWise works out what it is, its colours and how
          dressy it is. You can correct anything.
        </p>
      </div>
      <div className="step-picture" aria-hidden>
        <div className="viewfinder">
          <Garment name="kurta" color="#d6186c" trim="#ffd35c" />
          <span className="viewfinder-flash" />
        </div>
        <ul className="snap-tags">
          {TAGS.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </div>
    </li>
  );
}
