import { useEffect, useRef } from 'react';

type Props<Value extends string> = {
  legend: string;
  name: string;
  options: readonly { value: Value; label: string }[];
  selected: Value;
  /** The point is the middle of the pill, where a new dye starts to spread. */
  onPick: (value: Value, clientX: number, clientY: number) => void;
};

/** One choice out of a few. On a phone the pills are one row that swipes sideways. */
export function ChoicePills<Value extends string>(props: Props<Value>) {
  const { legend, name, options, selected, onPick } = props;
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = rowRef.current;
    const pill = row?.querySelector('input:checked')?.parentElement;
    if (row && pill) row.scrollLeft = pill.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2;
  }, [selected]);

  return (
    <fieldset className="pills">
      <legend data-dye>{legend}</legend>
      <div ref={rowRef} className="pills-row">
        {options.map(({ value, label }) => (
          <label key={value} data-dye>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === selected}
              onChange={(event) => {
                const box = (event.target.parentElement ?? event.target).getBoundingClientRect();
                onPick(value, box.left + box.width / 2, box.top + box.height / 2);
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
