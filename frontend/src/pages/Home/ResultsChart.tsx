import type { Results, SourceState } from '../../data/source';
import { budgets, sourceMessage } from '../../data/source';
import { Axis, axisDomain, Legend } from '../../components/Axis';
import { budgetNames, percent } from '../../lib/format';
export default function ResultsChart({ result }: { result: SourceState<Results> }) {
  return <section className="section home-results"><div className="inner">
    <h2 className="d2 center">The usual test holds up only when budgets are loose.</h2>
    {result.status === 'ready' ? <>
      <div className="result-rows">
        {budgets.map(b => {
          const row = result.data.results[b];
          return <div key={b} className="result-row">
            <h3 className="d3">{budgetNames[b]}</h3>
            <Axis row={row} domain={axisDomain(result.data)} inView />
            <div className="result-values cap"><span>True <b>{percent(row.truth)}</b></span><span>Usual A/B <b className="orange-text">{percent(row.naive_user)}</b></span><span>Split budget <b>{percent(row.budget_split)}</b></span></div>
          </div>;
        })}
      </div>
      <Legend /><p className="cap center results-source">Change in revenue. {result.data.source}.</p>
    </> : <p role="status" className="cap center results-source">{sourceMessage(result.status)}</p>}
  </div></section>;
}

