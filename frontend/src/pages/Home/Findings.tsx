import { Link } from 'react-router';
import type { CSSProperties } from 'react';
import type { Results, SourceState, TestedDesign } from '../../data/source';
import { budgets, sourceMessage } from '../../data/source';
import DesignFigure from '../../components/DesignFigure';
import CountUp from '../../motion/CountUp';
import { useSeen } from '../../motion/useSeen';
import { budgetNames, percent } from '../../lib/format';
import { verdict } from '../../lib/play';
import './Findings.css';

const next = [
  { question: 'Which of the four designs makes the fewest wrong calls?', shows: 'Wrong calls out of 100, for each design.' },
  { question: 'How tight can budgets get before the usual test points the wrong way?', shows: 'The budget level where the answer flips.' },
  { question: 'Does a better click model earn more revenue?', shows: 'Change in revenue, with its range of error.' },
];

function Chart({ data }: { data: Results }) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.4);
  const values = budgets.flatMap(b => [data.results[b].truth, data.results[b].naive_user]);
  const top = Math.max(0, ...values), bottom = Math.min(0, ...values), span = top - bottom || 1;
  const bar = (value: number, kind: string, i: number) => <div className={'finding-bar ' + kind} style={{
    '--from': (top - Math.max(0, value)) / span, '--size': Math.abs(value) / span, '--i': i,
  } as CSSProperties}>
    <span className={value < 0 ? 'down' : ''} />
    <b className={value < 0 ? 'down' : ''}><CountUp value={value} format={percent} run={seen} /></b>
  </div>;
  return <div ref={ref} className={'finding-chart' + (seen ? ' on' : '')}>
    {budgets.map((b, i) => <div className="finding-market" key={b}>
      <p className="sr-only">{budgetNames[b]} budgets: the usual test says {percent(data.results[b].naive_user)}, the real effect is {percent(data.results[b].truth)}.</p>
      <div className="finding-plot" aria-hidden="true">
        <i style={{ '--from': top / span } as CSSProperties} />
        {bar(data.results[b].naive_user, 'says', i * 2)}{bar(data.results[b].truth, 'real', i * 2 + 1)}
      </div>
      <h3>{budgetNames[b]} budgets</h3><p className="cap">{verdict(data, b, 'naive_user')}</p>
    </div>)}
  </div>;
}

function Ready({ data }: { data: Results }) {
  const right = (design: TestedDesign) => budgets.filter(b => verdict(data, b, design) === 'Right call').length;
  const [ref, seen] = useSeen<HTMLDivElement>(0.4);
  const total = budgets.length;
  return <>
    <h2 className="d2">The usual A/B test made the wrong call in {total - right('naive_user')} of {total} markets.</h2>
    <div className="finding-grid">
      <article className="finding-main">
        <Chart data={data} />
        <div className="finding-legend cap"><span><i className="says" />What the test says</span><span><i className="real" />The real effect</span></div>
      </article>
      <article className="finding-split" ref={ref}>
        <div><div className="finding-score"><CountUp value={right('budget_split')} format={v => String(Math.round(v))} run={seen} /> of {total}</div>
          <p>right calls when each version gets its own half of the budget.</p></div>
        <DesignFigure design="budget_split" />
      </article>
    </div>
    <p className="cap finding-source">Change in revenue. {data.source}. <Link className="calculation-link" to="/methodology#early">How this is calculated</Link></p>
  </>;
}

export default function Findings({ result }: { result: SourceState<Results> }) {
  return <section className="section home-findings"><div className="inner">
    {result.status === 'ready' ? <Ready data={result.data} /> : <><h2 className="d2">Main findings</h2><p role="status" className="cap finding-source">{sourceMessage(result.status)}</p></>}
    <h3 className="d3 finding-next-title">What we are measuring next</h3>
    <ul className="finding-next">
      {next.map(n => <li key={n.question}>
        <p>{n.question}</p>
        <div className="finding-blank" aria-hidden="true" /><span className="cap"><b>Not run yet.</b> {n.shows}</span>
      </li>)}
    </ul>
  </div></section>;
}
