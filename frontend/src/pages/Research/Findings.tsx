import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import Segments from '../../components/Segments';
import CountUp from '../../motion/CountUp';
import { useSeen } from '../../motion/useSeen';
import { sourceMessage } from '../../data/source';
import './Findings.css';

type Design = 'naive_user' | 'budget_split' | 'cluster' | 'switchback_4h';
type Market = 'normal' | 'peaky' | 'big';
type Choice = { id: Design; label: string };
type Loss = { lostPct: number; markets: number };
type Calls = { badShipped: number; goodMissed: number; badMarks: boolean[]; goodMarks: boolean[] };
type Stress = { id: Market; label: string; markets: number; tests: number; good: number; bad: number; decisions: Record<Design, Calls> };
type Data = {
  split: { baseAuctions: number; budget: (Loss & { level: number })[]; sizes: (Loss & { auctions: number })[] };
  money: { tests: number; good: number; bad: number; markets: number; horizons: number[]; breakEven: Record<Design, number[]> };
  stress: Stress[];
  decisionThresholdPct: number;
  designs: Choice[];
};

const moneyFormat = (v: number) => '$' + v.toFixed(2);
const pct = (v: number) => v.toFixed(2) + '%';
const integer = (v: number) => Math.round(v).toString();
const commas = (v: number) => v.toLocaleString('en-US');
const exaggeration = 20;

function valid(data: Data): boolean {
  try {
    const count = (n: number) => Number.isInteger(n) && n >= 0;
    const loss = (l: Loss) => Number.isFinite(l.lostPct) && l.lostPct >= 0 && count(l.markets);
    return data.designs.length === 4 && data.split.budget.length === 7 && data.split.sizes.length === 3
      && data.split.budget.every(loss) && data.split.sizes.every(loss)
      && data.money.horizons.length === 4 && data.designs.every(d =>
        data.money.breakEven[d.id].length === data.money.horizons.length
        && data.money.breakEven[d.id].every(n => count(n) && n <= 100))
      && data.stress.length === 3 && data.stress.every(m =>
        count(m.good) && count(m.bad) && m.good + m.bad <= m.tests
        && data.designs.every(d => {
          const c = m.decisions[d.id];
          const validMarks = (marks: boolean[], count: number, errors: number) =>
            marks.length === count && marks.every(flag => typeof flag === 'boolean') && marks.filter(Boolean).length === errors;
          return count(c.badShipped) && count(c.goodMissed)
            && validMarks(c.badMarks, m.bad, c.badShipped) && validMarks(c.goodMarks, m.good, c.goodMissed);
        }));
  } catch { return false; }
}

let saved: Data | undefined;

export default function Findings() {
  const [data, setData] = useState(saved);
  const [status, setStatus] = useState<'loading' | 'missing' | 'invalid' | 'error'>('loading');
  useEffect(() => {
    if (saved) return;
    const abort = new AbortController();
    fetch('/data/findings.json', { signal: abort.signal, headers: { Accept: 'application/json' } })
      .then(async r => {
        if (!r.ok) { setStatus(r.status === 404 ? 'missing' : 'error'); return; }
        const body = await r.json() as Data;
        if (!valid(body)) { setStatus('invalid'); return; }
        saved = body;
        setData(body);
      }).catch(() => { if (!abort.signal.aborted) setStatus('error'); });
    return () => abort.abort();
  }, []);
  if (!data) return <div className="findings-space findings-status" role="status">{sourceMessage(status)}</div>;
  return <div className="findings">
    <SplitWallet data={data.split} />
    <BreakEven data={data.money} designs={data.designs} />
    <StressField data={data.stress} designs={data.designs} threshold={data.decisionThresholdPct} />
    <p className="cap findings-honesty">Exploratory. Simulated markets. Counting experiments in money is not new (Azevedo et al., 2020; Chou et al., 2025; Sudijono et al., 2025).</p>
    <a className="calculation-link cap" href="https://github.com/aansensei/ad-auction-interference-sim/blob/main/report/README.md#4-results" target="_blank" rel="noreferrer">Read the full results on GitHub</a>
  </div>;
}

function SplitWallet({ data }: { data: Data['split'] }) {
  const middle = data.budget.findIndex(b => b.level === 1);
  const [stop, setStop] = useState(middle);
  const [size, setSize] = useState(data.baseAuctions);
  const atMiddle = stop === middle;
  const budget = data.budget[stop];
  const row = atMiddle ? data.sizes.find(s => s.auctions === size)! : budget;
  const auctions = atMiddle ? size : data.baseAuctions;
  const [ref, seen] = useSeen<HTMLElement>(0.25);
  const factor = row.lostPct * exaggeration;
  const sizes = data.sizes.map(s => s.auctions);
  const names = Object.fromEntries(sizes.map(n => [n, commas(n)]));
  return <article id="finding-split" className="finding finding-split" ref={ref} data-seen={seen}>
    <h3 className="d3">What does cutting a budget in two cost, when nothing else changes?</h3>
    <div className="findings-split-body">
      <div className="findings-wallet" aria-hidden="true" style={{ '--cut': (seen ? factor : 0) + '%', '--slice': seen ? factor / 100 : 0 } as CSSProperties}>
        <div className="findings-wallet-card">
          <div className="findings-half findings-half-left"><span className="wallet-silver" /><span className="wallet-grain" /></div>
          <div className="findings-half findings-half-right"><span className="wallet-orange" /><span className="wallet-grain" /></div>
          <div className="findings-sliver"><span className="wallet-orange" /><span className="wallet-grain" /></div>
        </div>
        <p className="cap findings-scale-note">Drawn {exaggeration} times wider than life</p>
      </div>
      <div className="findings-loss">
        <p className="cap">Revenue lost</p>
        <p className="findings-money-number"><span aria-hidden="true"><CountUp value={row.lostPct} format={moneyFormat} duration={.5} run={seen} /></span><span className="sr-only">{moneyFormat(row.lostPct)}</span></p>
        <p className="findings-every">of every $100</p>
        <p className="cap findings-percent" data-testid="split-percent">{pct(row.lostPct)}</p>
      </div>
    </div>
    <div className="findings-split-controls">
    <div className="findings-control">
      <div className="findings-control-label"><label htmlFor="finding-budget">Budget level</label><strong>{budget.level.toFixed(1)}</strong></div>
      <input className="findings-range" id="finding-budget" type="range" min={0} max={data.budget.length - 1} step={1}
        value={stop} onChange={e => { setStop(Number(e.target.value)); setSize(data.baseAuctions); }}
        aria-valuetext={budget.level.toFixed(1) + ' times past spending'} />
      <div className="findings-budget-ticks cap" aria-hidden="true">{data.budget.map((b, i) => <span style={{ '--tick': i / (data.budget.length - 1) * 100 + '%' } as CSSProperties} className={i === stop ? 'chosen' : ''} key={b.level}>{b.level.toFixed(1)}</span>)}</div>
    </div>
    <div className="findings-size-slot">
      <div className="findings-size" data-visible={atMiddle} inert={!atMiddle}>
        <p id="finding-size-label" className="cap">Auctions a day</p>
        <Segments labelledby="finding-size-label" options={sizes} value={size} names={names} onChange={setSize} />
      </div>
      <p className="cap findings-size-explanation" aria-hidden={atMiddle}>Other market sizes were measured only at the middle budget.</p>
    </div>
    </div>
    <p className="findings-takeaway">It costs most when budgets are about what advertisers spend anyway.</p>
    <p className="cap findings-source">Full simulator. {commas(auctions)} auctions a day, {row.markets} simulated markets. Identical versions.</p>
    <p className="sr-only" aria-live="polite">{moneyFormat(row.lostPct)} of every 100 dollars lost, {pct(row.lostPct)}.</p>
  </article>;
}

function BreakEven({ data, designs }: { data: Data['money']; designs: Choice[] }) {
  const [horizon, setHorizon] = useState(data.horizons[0]);
  const [share, setShare] = useState(() => Math.min(...designs.map(d => data.breakEven[d.id][0])) + 1);
  const [ref, seen] = useSeen<HTMLElement>(0.25);
  const at = data.horizons.indexOf(horizon);
  const threshold = data.breakEven.naive_user[at];
  const names = Object.fromEntries(data.horizons.map(h => [h, h + ' days']));
  return <article id="finding-worth" className="finding finding-worth" ref={ref} data-seen={seen}>
    <h3 className="d3">How many of your ideas have to be bad before testing pays?</h3>
    <p className="findings-answer" aria-live="polite">Counted over {horizon} days, Naive A/B beats launching everything once more than {threshold}% of your ideas are bad.</p>
    <div className="findings-rail">
      <div className="findings-rail-axis cap"><span>0%</span><span>50%</span><span>100%</span></div>
      <div className="findings-rail-bed">
        <div className="findings-rail-metal" aria-hidden="true"><span className="wallet-silver" /><span className="wallet-grain" /><div className="findings-rail-passed" style={{ transform: 'scaleX(' + share / 100 + ')' }} /><div className="findings-rail-cursor" style={{ transform: 'translateX(' + share + '%)' }}><i /></div></div>
        {designs.map(d => {
          const p = data.breakEven[d.id][at];
          const worth = share > p;
          return <div className="findings-rail-row" key={d.id} data-worth={worth}>
            <div className="findings-rail-label"><strong>{d.label}</strong><span><b>{p}%</b> <span className="findings-rail-verdict">{worth ? 'Worth running' : 'Not yet'}</span></span></div>
            <div className="findings-pin-track" aria-hidden="true" style={{ transform: 'translateX(' + (seen ? p : 0) + '%)' }}><i /></div>
          </div>;
        })}
      </div>
      <div className="findings-share">
        <div className="findings-control-label"><label htmlFor="finding-share">Your share of bad ideas</label><strong>{share}%</strong></div>
        <input className="findings-range" id="finding-share" type="range" min={0} max={100} step={1} value={share} aria-valuetext={share + '% bad ideas'} onChange={e => setShare(Number(e.target.value))} />
      </div>
    </div>
    <div className="findings-horizon four-choices">
      <p className="cap" id="finding-horizon-label">Counted over</p>
      <Segments labelledby="finding-horizon-label" options={data.horizons} value={horizon} names={names} onChange={setHorizon} />
    </div>
    <p className="findings-takeaway">No design earns the most in every case.</p>
    <p className="cap findings-source">Full simulator. {data.markets} simulated markets, {data.tests} tests of each design. Shares are pooled over all our good and bad cases and rounded. Inside one kind of case they can be very different.</p>
  </article>;
}

type Face = 'right' | 'bad' | 'missed' | 'absent';
type Selection = { market: Stress; design: Design };

function faceFor(selection: Selection, group: 'good' | 'bad', i: number): Face {
  const { market, design } = selection;
  if (i >= market[group]) return 'absent';
  const calls = market.decisions[design];
  if (group === 'bad' && calls.badMarks[i]) return 'bad';
  if (group === 'good' && calls.goodMarks[i]) return 'missed';
  return 'right';
}

// Reversals keep the currently visible face intact, then replace only the hidden face.
function FlipMark({ kind, revision, index, instant }: { kind: Face; revision: string; index: number; instant: boolean }) {
  const first = useRef(kind);
  const turn = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLElement>(null);
  const back = useRef<HTMLElement>(null);
  const last = useRef(revision);
  const movement = useRef<{ animation: Animation; from: number; to: number } | null>(null);
  const angle = useRef(0);
  useLayoutEffect(() => {
    const el = turn.current!, f = front.current!, b = back.current!;
    const paint = (face: HTMLElement, side: Face, rear: boolean) => {
      face.className = 'findings-mark-face ' + side + (rear ? ' back' : '');
    };
    if (instant || document.hidden || !el.animate) {
      movement.current?.animation.cancel();
      movement.current = null;
      paint(f, kind, false); paint(b, kind, true);
      angle.current = 0; el.style.transform = 'rotateY(0deg)';
      last.current = revision;
      return;
    }
    if (last.current === revision) return;
    last.current = revision;
    const previous = movement.current;
    const progress = previous?.animation.effect?.getComputedTiming().progress ?? 0;
    const from = previous ? previous.from + (previous.to - previous.from) * progress : angle.current;
    previous?.animation.cancel();
    const visible = Math.floor((from + 90) / 180);
    const to = (visible + 1) * 180;
    const rear = (visible + 1) % 2 !== 0;
    paint(rear ? b : f, kind, rear);
    angle.current = to;
    el.style.transform = 'rotateY(' + to + 'deg)';
    const animation = el.animate([{ transform: 'rotateY(' + from + 'deg)' }, { transform: 'rotateY(' + to + 'deg)' }], {
      duration: 450, delay: progress > 0 && progress < 1 ? 0 : index * 10, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both',
    });
    movement.current = { animation, from, to };
    animation.finished.then(() => {
      if (movement.current?.animation === animation) {
        movement.current = null;
        animation.cancel();
      }
    }).catch(() => {});
  }, [kind, revision, index, instant]);
  useEffect(() => () => movement.current?.animation.cancel(), []);
  return <div className="findings-mark" data-kind={kind} style={{ '--i': index } as CSSProperties}>
    <div className="findings-mark-turn" ref={turn}>
      <i ref={front} className={'findings-mark-face ' + first.current} />
      <i ref={back} className={'findings-mark-face ' + first.current + ' back'} />
    </div>
  </div>;
}

function StressField({ data, designs, threshold }: { data: Stress[]; designs: Choice[]; threshold: number }) {
  const [ref, seen] = useSeen<HTMLElement>(0.25);
  const reduced = useReducedMotion();
  const [selection, choose] = useState<Selection>({ market: data[0], design: 'budget_split' });
  const { market, design } = selection;
  const calls = market.decisions[design];
  const marketNames = Object.fromEntries(data.map(m => [m.id, m.label])) as Record<Market, string>;
  const designNames = Object.fromEntries(designs.map(d => [d.id, d.label])) as Record<Design, string>;
  const lead = market.id === 'normal' ? 'In the normal market' : market.id === 'peaky' ? 'With sharper peaks' : 'With large advertisers';
  const ship = calls.badShipped ? 'ships ' + calls.badShipped + ' of ' + market.bad + ' bad changes' : 'ships no bad change';
  const miss = calls.goodMissed ? 'misses ' + calls.goodMissed + ' of ' + market.good + ' good ones' : 'misses no good change';
  return <article id="finding-stress" className="finding finding-stress" ref={ref} data-seen={seen}>
    <h3 className="d3">Does this hold when a few advertisers are huge?</h3>
    <p className="findings-answer" aria-live="polite">{lead}, {designNames[design]} {ship}{calls.goodMissed ? ', but ' : ' and '}{miss}.</p>
    <div className="findings-stress-field">
      {(['bad', 'good'] as const).map(group => <div className="findings-mark-group" key={group}>
        <div className="findings-mark-head"><div><p className="cap">{group === 'bad' ? 'Bad shipped' : 'Good missed'}</p><p className="number" data-testid={group === 'bad' ? 'bad-shipped' : 'good-missed'} aria-hidden="true"><CountUp value={group === 'bad' ? calls.badShipped : calls.goodMissed} format={integer} duration={.5} run={seen} /></p><span className="sr-only">{group === 'bad' ? calls.badShipped : calls.goodMissed}</span></div><p className="cap">of {market[group]} {group} changes</p></div>
        <div className="findings-marks" aria-hidden="true">
          {Array.from({ length: Math.max(...data.map(m => m[group])) }, (_, i) => <FlipMark key={i} index={i}
            kind={faceFor(selection, group, i)} revision={market.id + '/' + design} instant={!!reduced || !seen} />)}
        </div>
      </div>)}
    </div>
    <div className="findings-mark-key cap" aria-hidden="true"><span><i className="findings-key bad" /> Bad shipped</span><span><i className="findings-key missed" /> Good missed</span><span><i className="findings-key right" /> Right call</span></div>
    <div className="findings-stress-controls">
    <div className="findings-market-control">
      <p id="finding-market-label" className="cap">Market</p>
      <Segments labelledby="finding-market-label" options={data.map(m => m.id)} value={market.id} names={marketNames} onChange={id => choose({ market: data.find(m => m.id === id)!, design })} />
    </div>
    <div className="findings-design-control four-choices">
      <p id="finding-design-label" className="cap">Design</p>
      <Segments labelledby="finding-design-label" options={designs.map(d => d.id)} value={design} names={designNames} columns={2} onChange={d => choose({ market, design: d })} />
    </div>
    </div>
    <p className="cap findings-source">Full simulator. {market.markets} simulated markets, {market.tests} tests per design. Good changes gain more than {threshold}%. Bad changes lose more than {threshold}%.</p>
  </article>;
}
