interface ChoiceProps<T extends string | number> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  hint?: string;
}

/** A row of buttons for picking one option. Built on radio inputs, so arrow keys work. */
export function Choice<T extends string | number>(p: ChoiceProps<T>) {
  return (
    <fieldset className="choice">
      <legend>{p.legend}</legend>
      <div className="choice-options">
        {p.options.map((o) => (
          <label key={o.value} className={o.value === p.value ? 'on' : ''}>
            <input
              type="radio"
              name={p.legend}
              checked={o.value === p.value}
              onChange={() => p.onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      {p.hint && <p className="hint-text">{p.hint}</p>}
    </fieldset>
  );
}
