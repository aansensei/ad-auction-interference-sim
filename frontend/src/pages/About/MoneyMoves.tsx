import type { CSSProperties } from 'react';
import CountUp from '../../motion/CountUp';
import { useSeen } from '../../motion/useSeen';
import { dollars } from '../../lib/format';

const days = [
  { label: 'Before the test', old: 50, new: 50 },
  { label: 'During the test', old: 45, new: 55 },
  { label: 'New version for everyone', old: 0, new: 100 },
];
const whole = (v: number) => dollars(Math.round(v));

export default function MoneyMoves() {
  const [ref, seen] = useSeen<HTMLDivElement>(0.5);
  return <div ref={ref} className={'money' + (seen ? ' on' : '')}>
    {days.map((d, i) => <div key={d.label} className="money-day" style={{ '--i': i } as CSSProperties}>
      <p className="cap">{d.label}<b>{whole(d.old + d.new)}</b></p>
      <div className="money-bar">
        {d.old > 0 && <span className="money-old" style={{ flexGrow: d.old }}><CountUp value={d.old} format={whole} run={seen} /></span>}
        <span className="money-new" style={{ flexGrow: d.new }}><CountUp value={d.new} format={whole} run={seen} /></span>
      </div>
    </div>)}
    <p className="cap money-key"><span><i className="money-old" />Old version</span><span><i className="money-new" />New version</span></p>
  </div>;
}
