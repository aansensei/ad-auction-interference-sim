import { useState } from 'react';
import { Axis, axisDomain, Legend } from '../../components/Axis';
import { budgets, type Budget, type Results } from '../../data/source';
import { budgetNames, percent } from '../../lib/format';
import { verdict } from '../../lib/play';
import CountUp from '../../motion/CountUp';

const meaning: Record<Budget, string> = {
  loose: 'Advertisers rarely run out of money.',
  medium: 'Many advertisers have to hold back.',
  tight: 'Advertisers spend everything they have.',
};

// the two designs that already have toy results
export default function BudgetPicker({ data }: { data: Results }) {
  const [budget, setBudget] = useState<Budget>('medium');
  const row = data.results[budget];
  return <section className="picker" aria-labelledby="picker-title">
    <h2 id="picker-title" className="d3">How tight are budgets in your market?</h2>
    <div className="picker-tabs" role="group" aria-labelledby="picker-title">
      <i aria-hidden="true" style={{ transform: `translateX(${budgets.indexOf(budget) * 100}%)` }} />
      {budgets.map(b => <button type="button" key={b} aria-pressed={b === budget} onClick={() => setBudget(b)}>{budgetNames[b]}</button>)}
    </div>
    <p className="picker-meaning">{meaning[budget]}</p>
    <Axis row={row} domain={axisDomain(data)} />
    <div className="picker-numbers" aria-live="polite">
      <div><div className="number orange-text"><CountUp value={row.naive_user} format={percent} /></div><p><b>Usual A/B</b><br />{verdict(data, budget, 'naive_user')}</p></div>
      <div><div className="number"><CountUp value={row.budget_split} format={percent} /></div><p><b>Split budget</b><br />{verdict(data, budget, 'budget_split')}</p></div>
      <div><div className="number"><CountUp value={row.truth} format={percent} /></div><p><b>The real effect</b><br />New version for everyone</p></div>
    </div>
    <Legend />
    <p className="cap market-source">Change in revenue. {data.source}.</p>
  </section>;
}
