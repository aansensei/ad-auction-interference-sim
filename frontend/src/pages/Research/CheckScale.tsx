import { useSeen } from '../../motion/useSeen';
import './CheckScale.css';

const zones = [
  { from: 0, to: 10, name: 'No sign in these numbers', range: 'Below 10%' },
  { from: 10, to: 50, name: 'Some may be moved money', range: '10% to below 50%' },
  { from: 50, to: 100, name: 'Most may be moved money', range: '50% or more' },
];

export default function CheckScale() {
  const [ref, seen] = useSeen<HTMLDivElement>(0.6);
  return <div ref={ref} className={'scale' + (seen ? ' on' : '')}>
    <div className="scale-bar" aria-hidden="true">{zones.map(z => <span key={z.from} style={{ flexGrow: z.to - z.from }} />)}</div>
    <div className="scale-ticks cap" aria-hidden="true">{[10, 50, 100].map(t => <span key={t} style={{ left: t + '%' }}>{t}%</span>)}</div>
    <ul>{zones.map(z => <li key={z.from}><i aria-hidden="true" /><span><b>{z.range}</b> {z.name}.</span></li>)}</ul>
  </div>;
}
