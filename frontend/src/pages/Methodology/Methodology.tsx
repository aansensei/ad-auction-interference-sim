import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import { pages } from '../../data/pages';
import Receipt from '../../components/Receipt/Receipt';
import DesignFigure from '../../components/DesignFigure';
import { designs, sourceMessage, useSource } from '../../data/source';
import { designNames } from '../../lib/format';
import CheckScale from '../Research/CheckScale';
import Contents from '../../components/Contents';
import Equation from './Equation';
import { BudgetFigure, CoverageFigure, Notation, TasteFigure, WorldsFigure } from './Figures';
import RangeFigure from './RangeFigure';
import '../../components/Receipt/Printer.css';
import './Methodology.css';

const sections = [
  ['market', 'The market'], ['truth', 'The real effect'], ['designs', 'Four ways to split'],
  ['lift', 'Measured lift'], ['range', 'Range and call'], ['score', 'Scoring a test'],
  ['early', 'The runs'], ['check', 'The Check page'], ['today', 'The Today page'],
] as const;
type SectionId = typeof sections[number][0];
const facts = [
  ['Visitors, half and half.', '100 visitor groups', '99'],
  ['Visitors, half and half, each half with its own wallets.', '100 visitor groups', '99'],
  ['Blocks of time. Half the blocks of every day get the new version.', 'Days', 'Days minus 1'],
  ['20 advertiser categories, half and half.', 'Categories', '9 (smaller side minus 1)'],
];

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const i = sections.findIndex(([key]) => key === id);
  return <section className={'method-section method-' + id} id={id} aria-labelledby={id + '-heading'}>
    <p className="method-index" aria-hidden="true">{i + 1}</p>
    <h2 id={id + '-heading'} className="d2" tabIndex={-1}>{id === 'early' ? 'Where the numbers come from' : sections[i][1]}</h2>{children}
  </section>;
}

export default function Methodology() {
  const { hash, state, key: locationKey } = useLocation();
  // the receipt from Research arrives already printed
  const [flown] = useState(useNavigationType() === 'PUSH' && !!state?.printed);
  const [current, setCurrent] = useState<SectionId>('market');
  const [reading, setReading] = useState(false);
  const results = useSource('results');
  useEffect(() => {
    const nodes = sections.map(([id]) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const body = document.querySelector('.method-content')!;
    const update = () => {
      const area = body.getBoundingClientRect();
      const at = innerHeight * .32;
      setReading(area.top < innerHeight * .6 && area.bottom > innerHeight * .5);
      const active = nodes.filter(el => el.getBoundingClientRect().top <= Math.max(110, innerHeight * .32)).at(-1);
      if (active?.id === 'today' && Math.abs((document.getElementById('check')?.getBoundingClientRect().top ?? 0) - active.getBoundingClientRect().top) < 2 && location.hash !== '#today') setCurrent('check');
      else if (active) setCurrent(active.id as SectionId);
      else setCurrent('market');
      const box = active?.getBoundingClientRect();
      body.parentElement!.style.setProperty('--read', box ? Math.min(1, Math.max(0, (at - box.top) / box.height)).toFixed(3) : '0');
    };
    addEventListener('scroll', update, { passive:true }); update();
    addEventListener('resize', update);
    return () => { removeEventListener('scroll', update); removeEventListener('resize', update); };
  }, []);
  useEffect(() => {
    if (!hash) return;
    const id = hash.slice(1);
    const target = document.getElementById(id);
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      document.getElementById(id + '-heading')?.focus({ preventScroll:true });
      setCurrent(id as SectionId);
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, locationKey]);

  return <div className="section page methodology-page"><PageMeta {...pages['/methodology']} />
    <div className="inner">
      <div className={'method-opening' + (flown ? ' flown' : ' printing')}><div><h1 className="d1" tabIndex={-1}>Every number has a receipt.</h1><p className="lead">From one auction to one decision. Tap a line to see how it is made.</p></div><div className="opening-printer"><span className="opening-slot" aria-hidden="true" /><div className="opening-path"><div className="paper-motion"><Receipt linked /></div></div></div></div>
      <div className="method-body">
        <Contents sections={sections} current={current} reading={reading} />
        <div className="method-content">
          <Notation />
          <Section id="market"><p className="lead">Every visitor and advertiser has a hidden taste, a list of 16 numbers. When they match, a click is more likely. With no taste match, the chance is 5%.</p>
            <TasteFigure />
            <Equation name="taste" />
            <Equation name="click" note="The sigmoid keeps the chance between 0 and 1." />
            <p>The new version changes the click chance by a fixed amount for each advertiser.</p>
            <Equation name="treatment" note="The change g is drawn once per advertiser, not once per auction." />
            <p>A bid is the value of a click times its chance.</p>
            <Equation name="auction" note="w is the value of a click, log-normal with parameters 0 and 0.3. The script A is the set of advertisers who may bid. If no bid clears the reserve, revenue is zero." />
            <p>Each advertiser belongs to one of 20 categories and always bids for its own category. It bids for other visitors with a small chance called the leak. Traffic is highest at 20:00.</p>
            <aside className="method-note"><strong>Daily budgets.</strong><p>Each advertiser has a daily wallet and adjusts its bids every 15 minutes so the money lasts.</p></aside>
          </Section>
          <Section id="truth"><p className="lead">A real company sees one world. We run the same market twice with the same visitors, arrival times and luck: all old, then all new.</p>
            <WorldsFigure />
            <Equation name="estimand" note="N is the same in both runs, so it cancels. The code stops if the counts differ." />
            <p>With shared wallets, auctions stop being separate.</p>
            <Equation name="interference" note="This breaks part of the Stable Unit Treatment Value Assumption (SUTVA). It happens when both groups spend from the same budget." />
          </Section>
          <Section id="designs"><p className="lead">Where you split the market determines what counts as independent information.</p>
            <div className="design-rows">{designs.map((d, i) => <article key={d}><DesignFigure design={d} replayOnHover={false} /><div><h3 className="d3">{designNames[d]}</h3><p>{facts[i][0]}</p><dl><div><dt>Groups for the error</dt><dd>{facts[i][1]}</dd></div><div><dt>Degrees of freedom</dt><dd>{facts[i][2]}</dd></div></dl></div></article>)}</div>
            <p>Auctions from the same person or on the same day are not independent. Counting each auction separately can make a range too narrow. Split budget and shared-wallet interference need the budgets being built.</p>
          </Section>
          <Section id="lift"><p className="lead">Compare revenue per auction, not the total revenue of two differently sized groups. Y is revenue and N is auctions.</p>
            <Equation name="rate" />
            <Equation name="lift" note="The logarithm puts doubling and halving equally far from zero. In the code, index 1 is new and index 0 is old." />
            <p>Category split compares growth instead, since the two sides may have started at different sizes.</p>
            <Equation name="category" note="Y is revenue during the test and X is revenue before it. This is difference in differences on the log scale." />
          </Section>
          <Section id="range"><p className="lead">How far could chance move the measured lift from (8)? Start with each group's contribution to uncertainty.</p>
            <Equation name="influence" note="Lowercase y and n are the revenue and auctions of one group." />
            <Equation name="se" note="This is the delta method for a ratio, with a small-sample correction for G groups." />
            <Equation name="interval" note="t is the 97.5% point of Student's t distribution for the right degrees of freedom." />
            <Equation name="decision" note="The indicator is 1 when the statement is true, otherwise 0. We fixed the 0.5% line before running the full experiment." />
            <details className="method-details"><summary>For the category split</summary><Equation name="categorySe" note="K is the number of categories on each side." /></details>
            <RangeFigure />
            <p className="range-warning">The range only covers chance. When two groups share a wallet, a narrow range can sit around the wrong number.</p>
          </Section>
          <Section id="score"><p className="lead">Repeat the whole experiment on many markets, called seeds. Compare each estimate with its market's real effect. M is the number of markets.</p>
            <CoverageFigure /><div className="score-grid">
              <Equation name="bias" />
              <Equation name="rmse" />
              <Equation name="coverage" />
              <Equation name="wrong" />
            </div>
          </Section>
          <Section id="early"><p className="lead">The main numbers on Overview, Play and the Plan picker use the main simulator: 50,000 visitors, 200 advertisers and 100,000 auctions a day, with 7 days before the test and 14 test days. Each number is an average over 50 simulated markets.</p>
            <p>The map of wrong calls on Plan, the split wallet chart on Research and the click model answer on Overview come from smaller runs of it: 2,000 users, 200 advertisers, 25,000 auctions and 14 test days in each of 50 markets. The new version is a model that learned from past clicks. It is one kind of market, so the sizes will not match the main numbers.</p>
            <p>Two answers on Overview use other runs of the main simulator: uneven budgets in 50 markets, and 28 test days in 10 markets. The cards by test length on Plan use the same 28-day runs.</p>
            <p>Each advertiser gets a loose, medium or tight budget.</p>
            <BudgetFigure />
            <Equation name="budget" note="S(1) is the spending when nobody lowers a bid, with the old click chances." />
            <p>Before the simulator was ready, we checked the idea on a smaller model with 100 advertisers, 50,000 auctions and 3 seeds. Every advertiser multiplies its bids by a pacing multiplier. That model corrects it in 200 small steps, so spending gets close to the budget.</p>
            <Equation name="pacing" note="j counts the steps from zero. One step can only change a bid by a factor between 0.8 and 1.25, and nobody bids above full value." />
            <p>The smaller model approximates a first-price pacing equilibrium (<Link to="/research">Conitzer et al., 2022</Link>). Unlike the main simulator, it uses an exponential click model and has no category routing.</p>
            {results.status === 'ready' ? <p>A gain counts when it is above {results.data.ship_threshold_pct.toFixed(1)}%. On Overview and Play the average has to be above it. In a single test the whole range has to be above it.</p> : <p role="status" className="cap">{sourceMessage(results.status)}</p>}
          </Section>
          <div className="method-tools">
            <Section id="check"><p className="lead">How much of the new group's gain did the old group lose?</p>
              <Equation name="moved" note="X is revenue before, Y is revenue during and gamma is the growth you expected. If the new group gained nothing, the share is zero." />
              <CheckScale /><p>These limits are rules of thumb, not statistical tests.</p><Link className="button light" to="/check">Open Check</Link>
            </Section>
            <Section id="today"><p className="lead">How much can you spend per day without overshooting your budget?</p>
              <Equation name="daily" note="B is the budget, S is spent, D is the days in the month and e is the finished days. Today counts as a day left." />
              <p>Speed is spend per day since the oldest suitable saved entry within the last 7 days, or since the start of the month. There is no speed forecast on the first day. A spent budget is marked empty before other pace rules.</p>
              <Equation name="forecast" note="v is the spending speed. Too fast is more than 5% above the budget, too slow is more than 5% below." />
              <p>The numbers stay in your browser.</p><Link className="button light" to="/today">Open Today</Link>
            </Section>
          </div>
          <p className="method-end"><a href="https://github.com/aansensei/ad-auction-interference-sim/issues" target="_blank" rel="noreferrer">Something looks wrong? Tell us.</a><Link to="/research" viewTransition>Back to Research for the papers</Link></p>
        </div>
      </div>
    </div>
  </div>;
}

