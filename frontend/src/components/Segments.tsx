import './Segments.css';

type Props<T extends string | number> = { labelledby: string; options: readonly T[]; value: T; names: Record<T, string>; onChange: (value: T) => void };

export default function Segments<T extends string | number>({ labelledby, options, value, names, onChange }: Props<T>) {
  return <div className="segments" role="group" aria-labelledby={labelledby}>
    <i aria-hidden="true" style={{ transform: `translateX(${options.indexOf(value) * 100}%)` }} />
    {options.map(o => <button type="button" key={o} aria-pressed={o === value} onClick={() => onChange(o)}>{names[o]}</button>)}
  </div>;
}
