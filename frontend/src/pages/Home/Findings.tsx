import { Link } from 'react-router';
import type { Results, SourceState } from '../../data/source';
import { sourceMessage, useSource } from '../../data/source';
import Outline from '../../components/Outline';
import Answers from './Answers';
import BudgetSlider from './BudgetSlider';
import MarketWall from './MarketWall/MarketWall';
import { wrongCalls } from './MarketWall/marketWallModel';
import './Findings.css';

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
    </> : bad ? <p role="status" className="cap finding-source">{sourceMessage(bad)}</p> : <div role="status"><span className="sr-only">{sourceMessage('loading')}</span><Outline space="wall-space" /></div>}
    <BudgetSlider result={result} />
    <h3 className="d3 answers-title">Three more questions, answered</h3>
    <Answers />
  </div></section>;
}
