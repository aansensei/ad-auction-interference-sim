import type { CSSProperties } from 'react';
import type { Results } from '../../data/source';
import { percent } from '../../lib/format';
import CountUp from '../../motion/CountUp';
import { useSeen } from '../../motion/useSeen';

// revenue index, old version for everyone = 100
export default function TwoWorlds({ data }: { data: Results }) {
  const [ref, seen] = useSeen<HTMLElement>(0.5);
  const { truth, naive_user } = data.results.medium;
  const top = Math.max(100, 100 + truth);
  const world = (label: string, value: number, kind: string, i: number) => <div className="world">
    <p>{label}<b><CountUp value={value} format={v => v.toFixed(1)} run={seen} /></b></p>
    <div className="world-track"><span className={kind} style={{ width: `${value / top * 100}%`, '--i': i } as CSSProperties} /></div>
  </div>;
  return <figure ref={ref} className={'worlds' + (seen ? ' on' : '')}>
    {world('Day one, old version for everyone', 100, 'old', 0)}
    {world('The same day again, new version for everyone', 100 + truth, 'new', 1)}
    <div className="worlds-numbers">
      <div><div className="number"><CountUp value={truth} format={percent} run={seen} /></div><p>The real effect</p></div>
      <div><div className="number orange-text"><CountUp value={naive_user} format={percent} run={seen} /></div><p>What the usual A/B test says</p></div>
    </div>
    <figcaption className="cap">Revenue, old version = 100. Medium budgets. {data.source}.</figcaption>
  </figure>;
}
