import { type CSSProperties } from 'react';
import Segments from '../../components/Segments';
import { budgets, designs, durations, leaks, type Budget, type Days, type Leak, type Plan } from '../../data/source';
import { budgetNames, designNames } from '../../lib/format';
import { useSeen } from '../../motion/useSeen';
import './TestLength.css';

const leakNames = { low: 'Rarely', medium: 'Sometimes', high: 'Often' };
const dayNames = { 7: '7 days', 14: '14 days', 28: '28 days' };

type Props = { plan: Plan; budget: Budget; leak: Leak; days: Days; onChange: (name: 'budget' | 'leak' | 'days', value: string | number) => void };

export default function TestLength({ plan, budget, leak, days, onChange }: Props) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.15);
  const n = plan.seeds;
  const row = (design: string, d: Days) => plan.rows.find(r => r.budget === budget && r.leak === leak && r.days === d && r.design === design);
  const wrong = (design: string, d: Days) => { const r = row(design, d); return r && Math.round(r.wrong_decision_rate * n); };
  const usual = durations.map(d => wrong('naive_user', d));
  const [first, , last] = usual;
  // one plain sentence for readers who only look at the title
  const answer = first === undefined || last === undefined ? '' : Math.max(first, last) === 0 ? `At ${budget} budgets there is nothing to fix. The usual test makes 0 wrong calls of ${n}.`
    : last < first ? `At ${budget} budgets it helps the usual test: from ${first} wrong calls to ${last}, of ${n}.`
    : `At ${budget} budgets, no. After ${days} days the usual test is wrong in ${usual[durations.indexOf(days)] ?? last} of ${n} markets.`;
  return <section className="length" aria-labelledby="length-title">
    <h2 id="length-title" className="d3">Would a longer test fix it?</h2>
    {answer && <p className="length-answer" aria-live="polite">{answer}</p>}
    <p className="length-lead">Each card is one simulated market. An empty wallet is a wrong call: launching something that does not pay, or dropping something that does.</p>
    <div className="length-controls">
      <div><h3 id="length-days">Days you can run</h3><Segments labelledby="length-days" options={durations} value={days} names={dayNames} onChange={v => onChange('days', v)} /></div>
      <div><h3 id="length-budget">Budgets</h3><Segments labelledby="length-budget" options={budgets} value={budget} names={budgetNames} onChange={v => onChange('budget', v)} /></div>
      <div><h3 id="length-leak">Advertisers bid outside their category</h3><Segments labelledby="length-leak" options={leaks} value={leak} names={leakNames} onChange={v => onChange('leak', v)} /></div>
    </div>
    <div className={'length-rows' + (seen ? ' on' : '')} ref={ref}>
      {designs.map((design, line) => {
        const count = wrong(design, days), bias = row(design, days)?.bias_pct;
        return <div className="length-row" key={design} style={{ '--line': line } as CSSProperties}>
          <h3>{designNames[design]}</h3>
          {count === undefined || bias === undefined ? <p className="length-count">Not run yet.</p> : <>
            <p className="length-count"><b>{count}</b> of {n} wrong</p>
            <div className="length-cards" aria-hidden="true" style={{ '--n': Math.min(n, 10) } as CSSProperties}>
              {Array.from({ length: n }, (_, i) => <div className="length-card" key={i} style={{ '--i': i } as CSSProperties}><div className={i < count ? 'turned' : ''}><span className="full" /><span className="empty" /></div></div>)}
            </div>
            <p className="cap">{Math.abs(bias) < 0.05 ? 'Reads the right size' : `Reads ${Math.abs(bias).toFixed(1)} points too ${bias < 0 ? 'low' : 'high'}`} on average. Wrong after {durations.map((d, i) => <span key={d}>{i === 0 ? '' : i === durations.length - 1 ? ' and ' : ', '}{d} days: <b>{wrong(design, d) ?? 'not run'}</b></span>)}.</p>
          </>}
        </div>;
      })}
    </div>
    <p className="cap market-source">{plan.source}, {n} markets for each choice.{n === 10 && ' That is a small sample: 0 wrong of 10 can still mean up to 3 in 10 in the long run.'}</p>
  </section>;
}
