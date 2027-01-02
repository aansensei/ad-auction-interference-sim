import { useState, type CSSProperties } from 'react';
import { div as MotionDiv } from 'motion/react-m';
import { useReducedMotion } from 'motion/react';
import { budgets, sliderTests, sourceMessage, type Results, type SourceState } from '../../data/source';
import { budgetNames, percent } from '../../lib/format';
import CountUp from '../../motion/CountUp';
import { settle } from '../../motion/springs';
import { useSeen } from '../../motion/useSeen';
import { sliderAnswer, sliderLabels, sliderMarks, sliderScale } from './budgetSliderModel';
import './BudgetSlider.css';

const lift = (value: number) => percent(value, 2);
const count = (value: number) => String(Math.round(value));
const testNames = { naive_user: 'Naive A/B', switchback_4h: 'Switchback', budget_split: 'Budget split' };

export default function BudgetSlider({ result }: { result: SourceState<Results> }) {
  return <section className="budget-slider" aria-labelledby="budget-slider-title">
    <h3 className="d3" id="budget-slider-title">What happens as budgets run short?</h3>
    {result.status === 'ready' ? <Slider data={result.data} /> : <p role="status" className="cap">{sourceMessage(result.status)}</p>}
  </section>;
}

function Slider({ data }: { data: Results }) {
  const [stop, setStop] = useState(0);
  const budget = budgets[stop], row = data.results[budget], scale = sliderScale(data);
  const answer = sliderAnswer(row, data.ship_threshold_pct);
  const reduced = useReducedMotion();
  const [ref, seen] = useSeen<HTMLDivElement>(0.3);
  const zero = scale.at(0) + '%';
  const announcement = `${budgetNames[budget]} budgets. ${sliderMarks.map(mark => `${sliderLabels[mark]} ${lift(row[mark])}`).join('. ')}. ${sliderTests.map(test => `${testNames[test]}: ${row.wrong_calls[test]} of ${data.seeds} wrong calls`).join('. ')}. ${answer}`;
  return <div ref={ref} className="budget-slider-body">
    <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
    <figure className="budget-slider-chart" style={{ '--zero': zero } as CSSProperties} aria-label="Average change in revenue on a shared scale">
      <div className="budget-slider-ticks cap" aria-hidden="true">
        <span>Revenue change</span><div className="budget-slider-tick-line"><span>{scale.low}%</span><span>0%</span><span>+{scale.high}%</span></div>
      </div>
      <div className="budget-slider-rows">
        {sliderMarks.map(mark => <div className="budget-slider-row" key={mark} data-mark={mark}>
          <span className="budget-slider-label">{mark === 'switchback_4h' ? <>Switchback <span className="budget-slider-nowrap">(4 hours) says</span></> : sliderLabels[mark]}</span>
          <div className="budget-slider-lane" aria-hidden="true">
            <MotionDiv className={'budget-slider-stem ' + mark} initial={false}
              animate={{ scaleX: seen || reduced ? (scale.at(row[mark]) - scale.at(0)) / 100 : 0 }}
              transition={reduced || document.hidden ? { duration: 0 } : settle} />
            <MotionDiv className="budget-slider-mark-track" initial={false}
              animate={{ x: (seen || reduced ? scale.at(row[mark]) : scale.at(0)) + '%' }}
              transition={reduced || document.hidden ? { duration: 0 } : settle}>
              <span className={'budget-slider-mark ' + mark} />
            </MotionDiv>
          </div>
          <span className={'budget-slider-value' + (mark === 'naive_user' ? ' orange-text' : '')} data-testid={`slider-${mark}`} aria-hidden="true"><CountUp value={row[mark]} format={lift} duration={0.5} run={seen} /></span>
          <span className="sr-only">{lift(row[mark])}</span>
        </div>)}
      </div>
      <figcaption className="budget-slider-answer" data-testid="slider-answer">{answer}</figcaption>
    </figure>

    <div className="budget-slider-calls">
      <p className="cap">Wrong calls in {data.seeds} simulated markets</p>
      {sliderTests.map(test => <div className="budget-slider-call" key={test}>
        <span>{testNames[test]}</span>
        <div className="budget-slider-wallets" aria-hidden="true" style={{ '--markets': data.seeds } as CSSProperties}>
          {Array.from({ length: data.seeds }, (_, i) => <i key={i} className={i < row.wrong_calls[test] ? 'wrong' : ''} />)}
        </div>
        <span className="budget-slider-count" data-testid={`slider-wrong-${test}`} aria-hidden="true"><CountUp value={row.wrong_calls[test]} format={count} duration={0.5} run={seen} /> of {data.seeds}</span>
        <span className="sr-only">{row.wrong_calls[test]} of {data.seeds}</span>
      </div>)}
      <p className="cap budget-slider-key"><i aria-hidden="true" /> Wrong call. A test ships only when its lower 95% bound is above {data.ship_threshold_pct}%.</p>
    </div>

    <div className="budget-slider-control" style={{ '--fill': `calc(${stop / (budgets.length - 1) * 100}% + ${22 * (1 - stop)}px)` } as CSSProperties}>
      <label htmlFor="overview-budget" className="cap">Budget level</label>
      <input id="overview-budget" type="range" min={0} max={budgets.length - 1} step={1} value={stop}
        aria-valuetext={`${budgetNames[budget]} budgets`} onChange={event => setStop(Number(event.target.value))} />
      <div className="budget-slider-stops" aria-hidden="true">{budgets.map((b, i) => <span key={b} className={i === stop ? 'chosen' : ''}>{budgetNames[b]}</span>)}</div>
    </div>
    <p className="cap budget-slider-source">{data.source}. Simulated markets. Averages only.</p>
  </div>;
}
