import type { Occasion } from './occasions';

type Props = {
  occasions: Occasion[];
  selected: Occasion;
  /** The point is where the new dye starts to spread. */
  onPick: (occasion: Occasion, clientX: number, clientY: number) => void;
};

export function OccasionPicker({ occasions, selected, onPick }: Props) {
  return (
    <fieldset className="occasions">
      <legend data-dye>Where are you going?</legend>
      <div className="occasions-options">
        {occasions.map((occasion) => (
          <label key={occasion.cloth} data-dye>
            <input
              type="radio"
              name="occasion"
              className="sr-only"
              checked={occasion === selected}
              onChange={(event) => {
                const box = (event.target.parentElement ?? event.target).getBoundingClientRect();
                onPick(occasion, box.left + box.width / 2, box.top + box.height / 2);
              }}
            />
            {occasion.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
