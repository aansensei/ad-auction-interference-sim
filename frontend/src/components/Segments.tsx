import TabPill from './TabPill';
import './Segments.css';

type Props<T extends string | number> = { labelledby: string; options: readonly T[]; value: T; names: Record<T, string>; onChange: (value: T) => void; columns?: number };

export default function Segments<T extends string | number>({ labelledby, options, value, names, onChange, columns = options.length }: Props<T>) {
  return <div className="segments" role="group" aria-labelledby={labelledby} style={{ gridTemplateColumns: 'repeat(' + columns + ', minmax(0,1fr))' }}>
    <TabPill at={options.indexOf(value)} columns={columns} rows={Math.ceil(options.length / columns)} />
    {options.map(o => <button type="button" key={o} aria-pressed={o === value} onClick={() => onChange(o)}>{names[o]}</button>)}
  </div>;
}
