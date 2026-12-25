import { Link } from 'react-router';
import type { Results, SourceState } from '../../data/source';
import { sourceMessage, useSource } from '../../data/source';
import MarketWall from './MarketWall/MarketWall';
import { wrongCalls } from './MarketWall/marketWallModel';
import './Findings.css';

const next = [
  { question: 'What changes when budgets do not match past spending?', shows: 'The same 50 cards, with uneven budgets.' },
  { question: 'How many days does each kind of test need?', shows: 'Wrong calls out of 100 after 7, 14 and 28 days.' },
  { question: 'Does a better click model earn more revenue?', shows: 'Change in revenue, with its range of error.' },
];

export default function Findings({ result }: { result: SourceState<Results> }) {
  const markets = useSource('markets');
  const ready = result.status === 'ready' && markets.status === 'ready';
  const bad = [result.status, markets.status].find(s => s !== 'ready' && s !== 'loading') as 'missing' | 'invalid' | 'error' | undefined;
  const wrong = ready ? wrongCalls(markets.data, 'medium', 'naive_user') : 0;
  return <section className="section home-findings"><div className="inner">
    <h2 className="d2"><span>Main finding</span>{ready ? `${markets.data.seeds} markets. ${wrong} wrong calls.` : 'How often the usual test is wrong.'}</h2>
    {ready ? <>
      <p className="lead">When budgets run short, both versions spend the same wallets. The usual A/B test picked the wrong version in {wrong === markets.data.seeds ? 'every' : `${wrong} of ${markets.data.seeds}`} simulated {wrong === markets.data.seeds ? 'market' : 'markets'}.</p>
      <MarketWall data={markets.data} results={result.data} />
      <p className="cap finding-source">{markets.data.source}, budgets based on past spending. Other ways to set budgets can turn the loss into a gain. <Link className="calculation-link" to="/methodology#early">How this is calculated</Link></p>
    </> : bad ? <p role="status" className="cap finding-source">{sourceMessage(bad)}</p> : <div className="wall-space" role="status"><span className="sr-only">{sourceMessage('loading')}</span></div>}
    <h3 className="d3 finding-next-title">What we are measuring next</h3>
    <ul className="finding-next">
      {next.map(n => <li key={n.question}>
        <p>{n.question}</p>
        <div className="finding-blank" aria-hidden="true" /><span className="cap"><b>Not ready yet.</b> {n.shows}</span>
      </li>)}
    </ul>
  </div></section>;
}
