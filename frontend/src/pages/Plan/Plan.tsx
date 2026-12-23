import { useSearchParams } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';
import { budgets, leaks, durations, designs, sourceMessage, useSource, type Plan as PlanData, type Budget, type Leak, type Days } from '../../data/source';
import { designNames, percent } from '../../lib/format';
import './Plan.css';

const descriptions = {
  naive_user: 'Half the users see the new version. Everyone spends one wallet, so the line can move.',
  budget_split: 'The wallet is cut in two first. Neither side can reach into the other.',
  switchback: 'Everyone gets the old version, then everyone gets the new one. Money spent early is gone later.',
  cluster: 'Some product categories get the new version. It works if advertisers stay in their own category.',
};

function DesignIllustrations() {
  return <div className="design-grid">
    {designs.map(design => <article className="design-panel" key={design}>
      <h2 className="d3">{designNames[design]}</h2><p>{descriptions[design]}</p>
      <div className="design-figure" aria-hidden="true">
        {design === 'naive_user' && <WalletCard seam={43} />}
        {design === 'budget_split' && <div className="design-halves"><WalletCard seam={100} line={false} /><WalletCard seam={0} line={false} /></div>}
        {design === 'switchback' && <div className="design-stripe">{[100, 0, 100, 0, 100, 0].map((v, i) => <WalletCard seam={v} key={i} line={false} />)}</div>}
        {design === 'cluster' && <div className="design-categories">{[100, 0, 0, 100].map((v, i) => <WalletCard seam={v} key={i} line={false} />)}</div>}
      </div>
    </article>)}
  </div>;
}

const budgetAnswers = { loose: 'Few', medium: 'Some', tight: 'Most' };

function MarketResults({ plan }: { plan: PlanData }) {
  const [params, setParams] = useSearchParams();
  const budget = budgets.includes(params.get('budget') as Budget) ? params.get('budget') as Budget : 'medium';
  const leak = leaks.includes(params.get('leak') as Leak) ? params.get('leak') as Leak : 'medium';
  const days = durations.includes(Number(params.get('days')) as Days) ? Number(params.get('days')) as Days : 14;
  const rows = plan.rows.filter(row => row.budget === budget && row.leak === leak && row.days === days).sort((a,b) => a.wrong_decision_rate - b.wrong_decision_rate);
  function update(name: string, value: string) {
    setParams({ budget, leak, days: String(days), [name]: value }, { replace: true, preventScrollReset: true });
  }
  return <section className="market-results">
    <h2 className="d3">Describe your market</h2>
    <div className="market-inputs">
      <label>Advertisers who run out of budget<select value={budget} onChange={e => update('budget', e.target.value)}>{budgets.map(b => <option value={b} key={b}>{budgetAnswers[b]}</option>)}</select></label>
      <label>Advertisers bidding across categories<select value={leak} onChange={e => update('leak', e.target.value)}>{leaks.map(l => <option value={l} key={l}>{l === 'low' ? 'Few' : l === 'medium' ? 'Some' : 'Most'}</option>)}</select></label>
      <label>Days you can run<select value={days} onChange={e => update('days', e.target.value)}>{durations.map(d => <option value={d} key={d}>{d}</option>)}</select></label>
    </div>
    <h3 className="d3">Wrong calls by design</h3>
    {rows.length ? <div className="market-ranks">
      {rows.map(row => <div className="market-row" key={row.design}>
        <h4>{designNames[row.design]}</h4><div className="rank-track" aria-hidden="true"><div className="rank-fill" style={{ width: row.wrong_decision_rate * 100 + '%' }} /></div>
        <div className="rank-number">{(row.wrong_decision_rate * 100).toFixed(1)} out of 100</div>
        <p className="cap">Bias {percent(row.bias_pct, 2)}, RMSE {row.rmse_pct.toFixed(2)}%, wrong-call SE {(row.wrong_decision_se * 100).toFixed(1)} percentage points.</p>
      </div>)}
      {designs.filter(d => !rows.some(r => r.design === d)).map(d => <div key={d} className="market-row"><h4>{designNames[d]}</h4><p>Not run yet.</p></div>)}
    </div> : <p role="status" className="cap">No results for this combination yet.</p>}
    <p className="cap market-source">{plan.source}. {plan.seeds} seeds. A wrong call means shipping something that does not help, or dropping something that does.</p>
  </section>;
}

export default function Plan() {
  const source = useSource('plan');
  return <section className="section page plan-page">
    <PageMeta title="Four ways to split a wallet" description="Compare designs that keep shared advertising budgets from misleading your experiment." />
    <div className="inner"><h1 className="d2" tabIndex={-1}>Four ways to split a wallet.</h1>
      {source.status === 'ready' ? <MarketResults plan={source.data} /> :
        <><p className="lead page-lead">Soon you will describe your market here and see how often each one makes the wrong call. We are still checking the simulator.</p>{source.status !== 'missing' && <p className="cap market-source" role="status">{sourceMessage(source.status)}</p>}</>}
      <DesignIllustrations />
    </div>
  </section>;
}
