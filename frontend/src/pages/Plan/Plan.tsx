import { lazy } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import { pages } from '../../data/pages';
import DesignFigure from '../../components/DesignFigure';
import NearScreen from '../../components/NearScreen';
import BudgetPicker from './BudgetPicker';
import TestLength from './TestLength';
import { budgets, leaks, durations, designs, sourceMessage, useSource } from '../../data/source';
import { designNames } from '../../lib/format';
import './Plan.css';

const CallMap = lazy(() => import('./CallMap/CallMap'));

const descriptions = {
  naive_user: 'Half the users see the new version. Everyone spends one wallet, so the line can move.',
  budget_split: 'The wallet is cut in two first. Neither side can reach into the other.',
  switchback: 'Everyone gets the old version, then everyone gets the new one. Money spent early is gone later.',
  cluster: 'Some product categories get the new version. It works if advertisers stay in their own category.',
};

function DesignIllustrations() {
  return <div className="design-grid">
    {designs.map(design => <article className="design-panel" key={design}>
      <h3 className="d3">{designNames[design]}</h3><p>{descriptions[design]}</p>
      <DesignFigure design={design} />
    </article>)}
  </div>;
}

export default function Plan() {
  const source = useSource('plan');
  const results = useSource('results');
  const early = useSource('early');
  const [params, setParams] = useSearchParams();
  const budget = budgets.find(b => b === params.get('budget')) ?? 'medium';
  const leak = leaks.find(l => l === params.get('leak')) ?? 'low';
  const days = durations.find(d => String(d) === params.get('days')) ?? 14;
  function update(name: 'budget' | 'leak' | 'days', value: string | number) {
    const copy = new URLSearchParams(params);
    copy.set(name, String(value));
    setParams(copy, { replace: true, preventScrollReset: true });
  }
  return <section className="section page plan-page">
    <PageMeta {...pages['/plan']} />
    <div className="inner"><h1 className="d2" tabIndex={-1}>Four ways to split a wallet.</h1>
      <p className="lead page-lead">Pick your budgets and see which test you can trust. The picker shows averages over 50 simulated markets. The map at the end shows single tests from smaller runs with a trained click model.</p>
      {results.status === 'ready' && <BudgetPicker data={results.data} budget={budget} onBudget={b => update('budget', b)} />}
      {source.status === 'ready' ? <TestLength plan={source.data} budget={budget} leak={leak} days={days} onChange={update} />
        : source.status !== 'missing' && <p className="cap market-source" role="status">{sourceMessage(source.status)}</p>}
      {early.status === 'ready' ? <NearScreen placeholder="call-map-space"><CallMap data={early.data} /></NearScreen> : early.status !== 'loading' && <p className="cap market-source" role="status">{sourceMessage(early.status)}</p>}
      <Link className="cap calculation-link" to={source.status === 'ready' ? '/methodology#score' : '/methodology#early'}>How this is calculated</Link>
      <h2 className="d3 design-title">How each one works</h2>
      <DesignIllustrations />
    </div>
  </section>;
}
